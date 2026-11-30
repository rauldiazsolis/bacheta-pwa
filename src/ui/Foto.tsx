import { useEffect, useState } from 'preact/hooks';
import type { Repositorio } from '../core/puertos/repositorio';

/** Foto de evidencia leída del repositorio (se libera al desmontar). */
export function Foto({
  repositorio,
  fotoId,
  alt,
}: {
  repositorio: Repositorio;
  fotoId: string | null;
  alt: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!fotoId) return;
    let creada: string | null = null;
    let vigente = true;
    void repositorio.obtenerFoto(fotoId).then((f) => {
      if (!f || !vigente) return;
      creada = URL.createObjectURL(new Blob([f.datos as Uint8Array<ArrayBuffer>], { type: f.tipoMime }));
      setUrl(creada);
    });
    return () => {
      vigente = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [repositorio, fotoId]);
  if (!fotoId) return <div class="foto sin-foto">Sin foto</div>;
  return url ? <img class="foto" src={url} alt={alt} /> : <div class="foto">…</div>;
}
