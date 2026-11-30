"""Convierte SEN2SRLite (RGBN x4, licencia MIT, ESA OpenSR) a ONNX para correr en el navegador.

Prueba primero el modelo completo (red + restricción de Fourier). Si no exporta o no
coincide con PyTorch, exporta solo la red y guarda la máscara pasa-bajos para que la
app aplique la restricción en JavaScript. Escribe un informe en public/models/sen2sr_export.json.
"""
import json, os, traceback
import numpy as np
import torch

OUT = "public/models"
os.makedirs(OUT, exist_ok=True)
report = {"steps": []}


def log(msg, **kw):
    print(msg, kw)
    report["steps"].append({"msg": msg, **kw})


def save_report():
    with open(f"{OUT}/sen2sr_export.json", "w") as f:
        json.dump(report, f, indent=2, default=str)


try:
    import mlstac
    mlstac.download(
        file="https://huggingface.co/tacofoundation/sen2sr/resolve/main/SEN2SRLite/NonReference_RGBN_x4/mlm.json",
        output_dir="model/rgbn",
    )
    model = mlstac.load("model/rgbn").compiled_model(device="cpu")
    model.eval()
    log("modelo cargado", type=type(model).__name__, children=[n for n, _ in model.named_children()])

    torch.manual_seed(0)
    x = (torch.rand(1, 4, 128, 128) * 0.25 + 0.02).float()
    with torch.no_grad():
        ref = model(x)
    log("salida torch", shape=list(ref.shape), mean=float(ref.mean()))

    def find(m, name):
        if hasattr(m, name):
            return getattr(m, name)
        for _, c in m.named_children():
            r = find(c, name)
            if r is not None:
                return r
        return None

    core = find(model, "sr_model")
    hc = find(model, "hard_constraint")

    import onnxruntime as ort

    def export(m, path, dynamo):
        torch.onnx.export(m, (x,), path, input_names=["lr"], output_names=["sr"], opset_version=18, dynamo=dynamo, external_data=False) if dynamo else \
            torch.onnx.export(m, (x,), path, input_names=["lr"], output_names=["sr"], opset_version=17, do_constant_folding=True)

    def check(path, target):
        s = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
        y = s.run(None, {"lr": x.numpy()})[0]
        return float(np.abs(y - target.numpy()).max())

    chosen = None
    for dynamo in (True, False):
        path = f"{OUT}/sen2sr_rgbn_x4.onnx"
        try:
            export(model, path, dynamo)
            err = check(path, ref)
            log("export completo", dynamo=dynamo, max_err=err, size=os.path.getsize(path))
            if err < 2e-3:
                chosen = {"variant": "full", "dynamo": dynamo, "max_err": err}
                break
        except Exception as e:
            log("falló export completo", dynamo=dynamo, error=repr(e)[:800])

    if chosen is None and core is not None:
        with torch.no_grad():
            ref_core = torch.clamp(core(x), min=0.0)
        for dynamo in (False, True):
            path = f"{OUT}/sen2sr_rgbn_x4.onnx"
            try:
                export(core, path, dynamo)
                err = check(path, core(x).detach())
                log("export red sola", dynamo=dynamo, max_err=err, size=os.path.getsize(path))
                if err < 2e-3:
                    chosen = {"variant": "core", "dynamo": dynamo, "max_err": err}
                    break
            except Exception as e:
                log("falló export red sola", dynamo=dynamo, error=repr(e)[:800])
        if chosen and hc is not None and hasattr(hc, "low_pass_mask"):
            mask = hc.low_pass_mask.detach().float().cpu().numpy()
            mask.astype("<f4").tofile(f"{OUT}/sen2sr_lowpass.bin")
            chosen["mask_shape"] = list(mask.shape)
            chosen["constraint_bands"] = str(getattr(hc, "bands", "all"))
            # Referencia para validar la restricción en JS
            np.asarray(x.numpy(), "<f4").tofile(f"{OUT}/sen2sr_test_in.bin")
            np.asarray(ref.numpy(), "<f4").tofile(f"{OUT}/sen2sr_test_out.bin")
            np.asarray(ref_core.numpy(), "<f4").tofile(f"{OUT}/sen2sr_test_core.bin")

    report["result"] = chosen
    if chosen:
        report["input"] = {"bands": ["B04", "B03", "B02", "B08"], "scale": "reflectancia 0-1", "patch": 128, "factor": 4}
except Exception:
    report["fatal"] = traceback.format_exc()[-3000:]
save_report()
print(json.dumps(report, indent=2, default=str))
