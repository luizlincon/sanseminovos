// Chama o cron interno a cada 20 s. Rode ao lado do site.
const url = `${process.env.WORKER_TARGET || "http://localhost:3000"}/api/cron`;
for (;;) {
  try {
    const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(60_000) });
    if (!r.ok) console.error("cron", r.status);
  } catch (e) {
    console.error("cron", e.message);
  }
  await new Promise((ok) => setTimeout(ok, 20_000));
}
