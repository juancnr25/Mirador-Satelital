"""Convierte SEN2SRLite (RGBN x4, licencia MIT, ESA OpenSR) a ONNX para correr en el navegador.

Cada intento de exportación corre en su propio proceso (una caída no detiene a los demás):
  full-legacy, full-dynamo: red + restricción de Fourier en un solo ONNX.
  core-legacy, core-dynamo: solo la red; la app aplica la restricción en JavaScript.
Escribe public/models/sen2sr_export.json con el resultado.
"""
import json, os, subprocess, sys, traceback

OUT = "public/models"
os.makedirs(OUT, exist_ok=True)


def load():
    import mlstac, torch
    mlstac.download(
        file="https://huggingface.co/tacofoundation/sen2sr/resolve/main/SEN2SRLite/NonReference_RGBN_x4/mlm.json",
        output_dir="model/rgbn",
    )
    model = mlstac.load("model/rgbn").compiled_model(device="cpu")
    model.eval()
    torch.manual_seed(0)
    x = (torch.rand(1, 4, 128, 128) * 0.25 + 0.02).float()
    return model, x


def find(m, name):
    if hasattr(m, name):
        return getattr(m, name)
    for _, c in m.named_children():
        r = find(c, name)
        if r is not None:
            return r
    return None


def attempt(variant):
    import numpy as np, torch
    model, x = load()
    part, mode = variant.split("-")
    net = model if part == "full" else find(model, "sr_model")
    with torch.no_grad():
        ref = net(x)
    path = f"{OUT}/try_{variant}.onnx"
    if mode == "dynamo":
        torch.onnx.export(net, (x,), path, input_names=["lr"], output_names=["sr"], opset_version=18, dynamo=True, external_data=False)
    else:
        torch.onnx.export(net, (x,), path, input_names=["lr"], output_names=["sr"], opset_version=17, do_constant_folding=True, dynamo=False)
    import onnxruntime as ort
    s = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
    y = s.run(None, {"lr": x.numpy()})[0]
    err = float(np.abs(y - ref.numpy()).max())
    print(json.dumps({"variant": variant, "max_err": err, "size": os.path.getsize(path), "out_shape": list(y.shape)}))


def extras():
    """Máscara pasa-bajos y datos de prueba para validar la restricción en JS."""
    import numpy as np, torch
    model, x = load()
    core, hc = find(model, "sr_model"), find(model, "hard_constraint")
    info = {"model_type": type(model).__name__, "hc_type": type(hc).__name__ if hc is not None else None}
    with torch.no_grad():
        full = model(x)
        c = torch.clamp(core(x), min=0.0)
    if hc is not None and hasattr(hc, "low_pass_mask"):
        m = hc.low_pass_mask.detach().float().cpu().numpy()
        m.astype("<f4").tofile(f"{OUT}/sen2sr_lowpass.bin")
        info["mask_shape"] = list(m.shape)
        info["constraint_bands"] = str(getattr(hc, "bands", "all"))
    np.asarray(x.numpy(), "<f4").tofile(f"{OUT}/sen2sr_test_in.bin")
    np.asarray(full.numpy(), "<f4").tofile(f"{OUT}/sen2sr_test_out.bin")
    np.asarray(c.numpy(), "<f4").tofile(f"{OUT}/sen2sr_test_core.bin")
    print(json.dumps(info))


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--try":
        attempt(sys.argv[2])
        sys.exit(0)
    if len(sys.argv) > 1 and sys.argv[1] == "--extras":
        extras()
        sys.exit(0)
    report = {"attempts": []}
    for v in ["full-legacy", "full-dynamo", "core-legacy", "core-dynamo"]:
        p = subprocess.run([sys.executable, __file__, "--try", v], capture_output=True, text=True, timeout=1200)
        last = (p.stdout.strip().splitlines() or [""])[-1]
        entry = {"variant": v, "code": p.returncode}
        try:
            entry.update(json.loads(last))
        except Exception:
            entry["stderr"] = p.stderr[-1500:]
        report["attempts"].append(entry)
        if p.returncode == 0 and entry.get("max_err", 1) < 2e-3:
            os.replace(f"{OUT}/try_{v}.onnx", f"{OUT}/sen2sr_rgbn_x4.onnx")
            report["result"] = {"variant": v.split("-")[0], "exporter": v.split("-")[1], "max_err": entry["max_err"]}
            break
    p = subprocess.run([sys.executable, __file__, "--extras"], capture_output=True, text=True, timeout=1200)
    try:
        report["extras"] = json.loads(p.stdout.strip().splitlines()[-1])
    except Exception:
        report["extras_error"] = p.stderr[-1500:]
    if report.get("result"):
        report["input"] = {"bands": ["B04", "B03", "B02", "B08"], "scale": "reflectancia 0-1", "patch": 128, "factor": 4}
    for f in os.listdir(OUT):
        if f.startswith("try_"):
            os.remove(os.path.join(OUT, f))
    with open(f"{OUT}/sen2sr_export.json", "w") as fh:
        json.dump(report, fh, indent=2)
    print(json.dumps(report, indent=2))
