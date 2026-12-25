const t0 = Date.now(), at = what => console.log(`--- ${what} at ${((Date.now() - t0) / 1000).toFixed(1)} s`);
try { await import('./cases.mjs'); } catch (error) { console.log('cases', error.stack); }
at('cases');
const { days } = await import('./day.mjs');
days(0, 4000, { wild: false, time: 45000 }); at('days');
days(0, 4000, { wild: true, name: 'wild', time: 35000 }); at('wild');
days(0, 4000, { wild: false, shapes: true, name: 'shape', time: 25000 }); at('shapes');
