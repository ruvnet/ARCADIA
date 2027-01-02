// Who draws maps beside the page (chart-worker.js says what may be asked of it and what comes back).
export const chartWorker = () => new Worker(new URL('./chart-worker.js', import.meta.url), { type: 'module' });
