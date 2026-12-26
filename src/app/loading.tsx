/** Esqueleto no formato do card enquanto as ofertas carregam. */
export default function Carregando() {
  return (
    <div role="status" aria-label="Carregando" aria-busy="true">
      <div className="esqueleto h-44 rounded-[26px] bg-tinta/80" />
      <div className="mx-3 -mt-7 h-14 rounded-full bg-papel shadow" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-[22px] border border-linha bg-papel">
            <div className="esqueleto aspect-[4/3] rounded-none" />
            <div className="space-y-2 p-4">
              <div className="esqueleto h-6 w-2/3" />
              <div className="esqueleto h-4 w-full" />
              <div className="esqueleto h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
