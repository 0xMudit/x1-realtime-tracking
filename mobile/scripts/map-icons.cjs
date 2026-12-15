/* global __dirname */
// Run with node mobile/scripts/map-icons.cjs after changing public/vehicles.
// Compile once for native map markers. No SVG parsing or view snapshots on the phone.
const path = require("node:path");
const fs = require("node:fs");
const { Buffer } = require("node:buffer");
const sharp = require("sharp");

const source = path.resolve(__dirname, "../../public/vehicles");
const dest = path.resolve(__dirname, "../assets/markers");
fs.mkdirSync(dest, { recursive: true });

async function compile(scale) {
  const svg = (w, h, body) => Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w*scale}" height="${h*scale}" viewBox="0 0 ${w} ${h}">${body}</svg>`
  );
  const save = (name, input, layers = []) => sharp(input).composite(layers).png()
    .toFile(path.join(dest, name + (scale === 1 ? "" : "@" + scale + "x") + ".png"));
  const glow = (color, opacity) => `<defs><radialGradient id="light">
    <stop stop-color="${color}" stop-opacity="${opacity}"/>
    <stop offset=".55" stop-color="${color}" stop-opacity="${opacity*.56}"/>
    <stop offset="1" stop-color="${color}" stop-opacity="0"/>
  </radialGradient></defs>`;
  for (const [kind, height] of Object.entries({ cab: 34, bike: 30, auto: 34, bus: 44 })) {
    const art = path.join(source, kind + "-3d.webp");
    for (const booked of [false, true]) {
      const size = booked ? Math.round(height * 1.45) : height;
      const input = await sharp(art).resize({ height: size * scale }).png().toBuffer();
      if (!booked) {
        await save(kind, input);
        continue;
      }
      const side = size + 16;
      await save(kind + "-active", svg(side, side, glow("#26ffac", .85) +
        `<ellipse cx="${side/2}" cy="${side/2}" rx="${side*.4}" ry="${side/2}" fill="url(#light)"/>`), [{ input }]);
    }
  }
  const sheet = path.join(source, "passengers.svg");
  async function person(index, width, left, top) {
    const unit = 64 * scale;
    const input = await sharp(sheet, { density: 72 * scale })
      .extract({ left: index * unit, top: 0, width: unit, height: 88 * scale })
      .resize(width * scale).png().toBuffer();
    return { input, top: top * scale, left: left * scale };
  }
  await save("pickup", svg(52, 60, glow("#0cff97", .7) +
    '<ellipse cx="26" cy="49" rx="26" ry="11" fill="url(#light)"/>' +
    '<ellipse cx="26" cy="49" rx="16" ry="6" fill="#006241" stroke="#87ffd0" stroke-width="1.5"/>'),
    [await person(0, 36, 8, 1)]);
  await save("dropoff", svg(18, 18, '<circle cx="9" cy="9" r="7" fill="#f05b51" stroke="white" stroke-width="2"/>'));
  for (const [index, color] of ["#ffcf53", "#ff892e", "#ff4833"].entries()) {
    const group = index === 0 ? [await person(1, 22, 19, 8)] :
      [await person(3, 21, 27, 6), await person(index === 1 ? 2 : 1, 22, 12, 9)];
    await save("demand-" + index, svg(60, 60, glow(color, .45) +
      '<circle cx="30" cy="35" r="25" fill="url(#light)"/>' +
      `<circle cx="30" cy="35" r="${16+index*4}" fill="${color}" fill-opacity=".14"/>`), group);
  }
}
(async () => {
  for (const scale of [1, 2, 3]) await compile(scale);
})().catch(error => { console.error(error); process.exitCode = 1; });
