import { HORARIOS, janelaDeDatas } from "@/lib/visitas";

export default function QuandoVisita() {
  const { min, max } = janelaDeDatas();
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="rotulo">Dia<input type="date" name="dia" min={min} max={max} required className="campo" /></label>
      <label className="rotulo">Horário
        <select name="hora" required defaultValue="" className="campo">
          <option value="" disabled>Escolha</option>
          {HORARIOS.map((h) => <option key={h}>{h}</option>)}
        </select>
      </label>
    </div>
  );
}
