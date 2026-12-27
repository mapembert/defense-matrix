// Runs jobs on several CPU cores. Leaves cores free (and lowers its priority) so a live game server stays smooth.
'use strict';
const { Worker, isMainThread, parentPort } = require('worker_threads');
const os = require('os');
if (!isMainThread) {
  const P = require('./play.js');
  parentPort.on('message', ({ i, job }) => { try { parentPort.postMessage({ i, r: job.enemy ? P.duel(job) : P.play(job) }); } catch (e) { parentPort.postMessage({ i, err: e.stack }); } });
} else {
  const size = +process.env.WORKERS || Math.max(1, Math.floor(os.cpus().length * 0.7));
  let workers = null;
  const start = () => { try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) {} workers = Array.from({ length: size }, () => new Worker(__filename)); };
  function run(jobs, onTick) { // results come back in job order, whatever order they finish in
    if (!workers) start();
    return new Promise((resolve, reject) => {
      const out = new Array(jobs.length); let next = 0, done = 0; if (!jobs.length) return resolve(out);
      const feed = (w) => { if (next < jobs.length) { const i = next++; w.postMessage({ i, job: jobs[i] }); } };
      for (const w of workers) {
        w.removeAllListeners(); w.on('error', reject);
        w.on('message', ({ i, r, err }) => { if (err) return reject(new Error(`job ${JSON.stringify(jobs[i])}\n${err}`)); out[i] = r; done++; if (onTick) onTick(done, jobs.length); if (done === jobs.length) resolve(out); else feed(w); });
        feed(w);
      }
    });
  }
  module.exports = { run, size, stop: () => { if (workers) workers.forEach((w) => w.terminate()); workers = null; } };
}
