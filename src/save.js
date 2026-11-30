// Guardar y compartir archivos: en el APK usa el sistema de archivos nativo
// (Documentos/Mirador) y la hoja de compartir de Android; en el navegador,
// descarga directa o Web Share.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = () => Capacitor.isNativePlatform();

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function writeNative(blob, name, directory) {
  const data = await blobToBase64(blob);
  const res = await Filesystem.writeFile({ path: `Mirador/${name}`, data, directory, recursive: true });
  return res.uri;
}

// Devuelve un texto para mostrar al usuario.
export async function saveBlob(blob, name) {
  if (isNative()) {
    try {
      await writeNative(blob, name, Directory.Documents);
      return `Guardado en Documentos/Mirador/${name}`;
    } catch (e) {
      // Algunos Android no dejan escribir en Documentos: se ofrece compartir.
      await shareBlob(blob, name);
      return 'Elige dónde guardarlo';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return `Descargado: ${name}`;
}

export async function shareBlob(blob, name, title = name) {
  if (isNative()) {
    const uri = await writeNative(blob, name, Directory.Cache);
    await Share.share({ title, files: [uri], dialogTitle: 'Compartir' });
    return '';
  }
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return '';
    } catch (e) {
      if (e.name === 'AbortError') return '';
    }
  }
  return saveBlob(blob, name);
}
