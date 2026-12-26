/** Horários de meia em meia hora, das 8h às 18h (mesma regra do banco). */
export const HORARIOS = Array.from({ length: 21 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

const diaBR = (ms: number) => new Date(ms - 3 * 3600_000).toISOString().slice(0, 10);
export const janelaDeDatas = (agora = Date.now()) => ({ min: diaBR(agora), max: diaBR(agora + 30 * 86_400_000) });

export const STATUS: Record<string, string> = { pendente: "Aguardando a loja", confirmada: "Confirmada", recusada: "Recusada", cancelada: "Cancelada", expirada: "Venceu sem resposta", realizada: "Horário já passou — registre o desfecho", compareceu: "Compareceu", faltou: "Faltou" };

const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
const escapar = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Arquivo de agenda com alarmes: o próprio celular lembra na véspera e 2h antes. */
export function agendaICS(v: { id: string; quando: string; veiculo: string; loja: string; endereco: string }, link: string) {
  const inicio = new Date(v.quando).getTime();
  const alarme = (t: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapar(`Visita: ${v.veiculo}`)}`, `TRIGGER:-${t}`, "END:VALARM"];
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//San Seminovos//Visitas//PT-BR", "BEGIN:VEVENT",
    `UID:${v.id}@sanseminovos.tech`, `DTSTAMP:${utc(Date.now())}`, `DTSTART:${utc(inicio)}`, `DTEND:${utc(inicio + 3600_000)}`,
    `SUMMARY:${escapar(`Visita: ${v.veiculo} (${v.loja})`)}`, `LOCATION:${escapar(v.endereco)}`, `DESCRIPTION:${escapar(link)}`,
    ...alarme("P1D"), ...alarme("PT2H"), "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
