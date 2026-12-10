function parseFluidAmount(value) {
  if (value === '' || value === null || value === undefined) return 0;
  const parsed = Number(String(value).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export function formatFluidNumber(num) {
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

export function computeChartMetrics(rows) {
  const intakeTotals = [];
  const outputTotals = [];

  let runningIntake = 0;
  let runningOutput = 0;
  let latestWeight = '';

  for (let i = 0; i < 24; i += 1) {
    const row = rows[i] || {};
    runningIntake += parseFluidAmount(row.intake);
    runningOutput += parseFluidAmount(row.output);

    intakeTotals.push(runningIntake);
    outputTotals.push(runningOutput);

    const w = String(row.weight || '').trim();
    if (w && w !== '-') {
      latestWeight = w;
    }
  }

  return {
    intakeTotals,
    outputTotals,
    totalIntake: runningIntake,
    totalOutput: runningOutput,
    latestWeight,
  };
}
