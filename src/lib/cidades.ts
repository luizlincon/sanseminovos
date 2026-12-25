// Coordenadas aproximadas, usadas só para ordenar por proximidade.
export const CIDADES: Record<string, [number, number]> = {
  "Brasília": [-15.794, -47.883], "Águas Claras": [-15.84, -48.026], "Ceilândia": [-15.819, -48.108],
  "Gama": [-16.016, -48.064], "Guará": [-15.82, -47.98], "Núcleo Bandeirante": [-15.871, -47.968],
  "Planaltina": [-15.62, -47.65], "Recanto das Emas": [-15.907, -48.063], "Samambaia": [-15.876, -48.084],
  "Santa Maria": [-16.019, -48.013], "São Sebastião": [-15.902, -47.77], "Sobradinho": [-15.65, -47.79],
  "Sudoeste": [-15.797, -47.926], "Taguatinga": [-15.833, -48.057], "Vicente Pires": [-15.805, -48.03],
  "Águas Lindas de Goiás": [-15.767, -48.281], "Luziânia": [-16.253, -47.95], "Valparaíso de Goiás": [-16.065, -47.975],
};
export const NOMES_CIDADES = Object.keys(CIDADES);
export function distancia(a: [number, number], b: [number, number]) {
  return Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180));
}
