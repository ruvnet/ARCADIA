# ADR-038: One car, with tyres that slip

Date: 31 December 2026. State: built.

## What was wanted

"Improve driving game dynamics and simulation."

## What there was

Two cars. On Rapier four rays under a box, whose tyres stopped nine tenths of any sideways motion in each step: it held far more than it should, never slid, had no gears, and drove the same on a road, on grass and
on snow. On Jolt the library's own vehicle, with gears and slip. No demo drove that one.

## What was decided

1. **One car for both** (`engine/play/car.js`), on the body and the rays that either physics gives. Jolt's vehicle is gone. One model is tuned, tested and written about once, and a game plays the same on both.
2. **It steps itself five times in each step of the physics**, on a copy of its own motion, and hands the body one push at the end. Springs and spinning wheels need the finer step; the rest of the world does not have to pay for it.
3. **A tyre is rubber that is bent and laid down fresh as it rolls.** The one rule holds from a standstill on a slope to a slide at speed. A formula over slip alone divides by the speed and shakes at rest.
4. **Help is a setting**, and starts at 0.8. A thumb on glass cannot catch a slide as a wheel in the hand can.
5. **What a wheel stands on is read from the world file**, with the weather over it (`engine/play/road.js`).
6. **Rivals drive a line and not from gate to gate**: the road's middle is moved within its width until its bends are least, then the speed of each place follows from its bend and from the braking before the next.
7. **On a phone, gas and brake are buttons.** On one stick full throttle and full lock at once cannot be had, and holding a thumb forward for a whole race is tiring.

## What it costs

- A car on a meadow is slower than it was, and slides on snow. Worlds made earlier feel that; `grip` puts it back.
- Not modelled: damage, tyre wear and heat, fuel, a clutch or gears by hand, a trailer.
- Nobody here has held it in a hand: the numbers are measured, the feel has to be told by whoever plays.
