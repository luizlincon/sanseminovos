const DESENHOS = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  explorar: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm5 12 4 4",
  anunciar: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 5v8m-4-4h8",
  chat: "M4 5h16v11H9l-5 4z",
  conta: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c1-4 4-6 8-6s7 2 8 6",
  favorito: "M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.400 12 20 12 20z",
  comparar: "M7 4 3 8l4 4M3 8h13m1 4 4 4-4 4m4-4H8",
  financiar: "M3 6h18v12H3zm9 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  visitas: "M4 6h16v15H4zM4 10h16M8 3v4m8-4v4",
  alertas: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zm4 5h4",
  hoje: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 4v5l3 2",
  clientes: "M9 5a3.5 3.5 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM3 20c1-4 3-5 6-5s5 1 6 5m1-15a3 3 0 0 1 0 6m2 4c2 1 2.500 2 3 5",
  anuncios: "M4 16v-4l2-5h12l2 5v4zm0 0v3m16-3v3M7 13h.01M17 13h.01",
  mais: "M5 12h.01M12 12h.01M19 12h.01",
};
export type NomeIcone = keyof typeof DESENHOS;
export default function Icone({ nome, className = "h-[22px] w-[22px]" }: { nome: NomeIcone; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={DESENHOS[nome]} />
    </svg>
  );
}
