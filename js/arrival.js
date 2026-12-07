// When the camera has arrived at today's scene.
// main.js hands over the promise from showScene(); steps that should wait for the world to settle
// (the creature's small talk on the main scene) await arrival().
let arrived = Promise.resolve();
export const setArrival = (p) => { arrived = Promise.resolve(p).catch(() => {}); };
export const arrival = () => arrived;
