"use client";

export default function ErrorPage() {
  return (
    <div className="card space-y-3">
      <h1 className="text-lg font-semibold">No se pudieron cargar los datos</h1>
      <p className="text-sm text-stone-600">Revisa tu conexión e inténtalo otra vez.</p>
      <button className="btn" onClick={() => window.location.reload()}>Reintentar</button>
    </div>
  );
}
