# How the thunder synthesizer works

This page explains how the synthesizer makes thunder, one stage at a time. You need some school algebra and a little programming, but no background in acoustics.

For a gentler start, [open the tutorial](lessons/index.html). Its lessons teach parts of this page step by step, with sounds.

No recordings are used to make the sound. The program builds a lightning channel, works out the sound each small piece of it makes, and follows that sound through the air and around the landscape to your ears.

Most sections end with an experiment you can try on the page, `thunder-synthesiser.html`. Press Alt+G to generate and play from anywhere on the page. Focus stays in the control you are changing, so you can compare settings quickly. Formulas are written in plain text and explained in words.


## The whole process in brief

1. Draw a random, crooked lightning channel in three dimensions.
2. Cut it into thousands of short elements, each a few metres long.
3. Give each element one short pressure pulse.
4. Work out when each pulse reaches the listener, and how strong and how long it is by then.
5. Blur the pulses with air turbulence, and remove the high frequencies that the air absorbs.
6. Add the sound scattered back by the landscape.
7. Reduce the very lowest frequencies and play the result.

All of this is in the first script block of the page, in an object called `ThunderCore`. It is ordinary JavaScript that fills an array with numbers. The Web Audio part of the browser only plays the finished array.

## Stage 1: the lightning channel

**In the code:** `buildChannel` and `refine`

A cloud-to-ground flash has three parts here:

- a main channel from the ground up to the cloud base
- branches off the main channel
- long, mostly horizontal leaders spreading through the cloud

The path is a random walk. It moves in steps of 40 metres, and each step turns by a random angle and is then pulled gently towards the general direction of travel. The "Tortuosity" control sets the size of the turns.

Real lightning is crooked at every scale, so each 40-metre step is then roughened by midpoint displacement. Find the middle of the step, push it sideways by a random amount, and repeat with each half. Four rounds turn one step into 16 elements. The same method is used to draw fractal mountains and coastlines.

A flash usually has several return strokes a few hundredths of a second apart. Later strokes re-use the main channel, more weakly, and light up new leaders in the cloud. Each stroke is calculated separately. If strokes were copies of one another, the ear would notice the repeat.

### Why thunder lasts so long

The page `lessons/why-thunder-lasts.html` teaches this section step by step, with sounds.

Lightning is over in a fraction of a second. Thunder lasts because sound from the far parts of the channel takes longer to reach you:

    arrival time = distance / speed of sound

    speed of sound = 331.3 * sqrt(1 + temperature / 273.15)      in m/s, temperature in Celsius

At 18 degrees the speed is about 342 metres per second.

Take a straight, vertical channel 2,200 metres high, 1,000 metres away. Pythagoras gives the distance to its top:

    sqrt(1000^2 + 2200^2) = 2417 metres

The top is 1,417 metres further away than the bottom, so the sound lasts 1417 / 342 = 4.1 seconds.

Move the same channel 4,000 metres away. Its top is now 4,565 metres away, only 565 metres further than the bottom, and the sound lasts 1.7 seconds. The same vertical channel makes longer thunder when it is closer.

**Try it**

1. Start from "A few kilometres away".
2. Set these to zero: tortuosity, branches, micro-tortuosity, channel length inside the cloud, turbulence, lapse rate, landscape reverberation and ground reflection.
3. Set return strokes to 1 and cloud base height to 2200.
4. Generate at 1 km, then at 4 km.

The test tools measured 4.2 seconds and 1.6 seconds, close to the sums above. This bare rod also sounds nothing like thunder, which shows how much the remaining stages do.

## Stage 2: the pulse from each element

**In the code:** `addNWave`, and the first part of `render`

The page `lessons/why-thunder-is-deep.html` teaches this stage step by step, with sounds.

The stroke heats the channel so quickly that the air explodes outward as a shock wave. The shock expands until it has used up its energy pushing back the surrounding air. The distance at which this happens is the relaxation radius:

    relaxation radius = sqrt(energy per metre / (pi * air pressure))

This comes from work by Arthur Few in the 1960s. The formula says that a cylinder of air of that radius, multiplied by air pressure, equals the energy released in each metre of channel.

For 100 kilojoules per metre and normal air pressure of 101,325 pascals, the radius is 0.56 metres.

The pulse lasts about as long as sound takes to cross twice that radius:

    pulse length = 2 * relaxation radius / speed of sound

Here that is 3.3 milliseconds.

The pulse is called an N-wave because a graph of its pressure looks like a capital letter N. Pressure jumps up almost instantly, falls steadily through normal to below normal, then recovers. The area above normal equals the area below it, because a sound wave pushes the air as much as it pulls it.

A steep jump contains high frequencies. A long pulse contains low ones. More energy means a larger radius, a longer pulse and a deeper sound.

**Try it:** with the level mode on physical, set the energy to 10, then 1000. The second is louder and deeper. To compare the pitch alone, set the level mode to automatic.

### Amps, volts and watts

**In the code:** `electrical`

After each render, the page lists the electrical size of the strike. The heat in each metre goes as the square of the electric charge there, and the current goes as the charge. So both current and voltage follow the square root of the energy:

    peak current = 30,000 amps * sqrt(energy per metre / 100 kJ)
    charge per metre = 0.001 coulombs * sqrt(energy per metre / 100 kJ)
    voltage = 2 * total energy / total charge
    peak power = peak current * voltage

The two starting figures, 30,000 amps and 0.001 coulombs per metre, are typical of a first stroke. The results are estimates of the right order. They do not affect the sound.

An electron volt is a unit of energy, not of voltage. It is the energy one electron gains from one volt, about 1.6 * 10^-19 joules.

### Pushing past nature

Most controls accept values far beyond their natural range, and each hint gives both ranges. At 20,000 kilojoules per metre the relaxation radius is 7.9 metres and the pulse is 46 milliseconds long, so its main pitch is near 22 hertz, at the bottom edge of hearing.

Stronger shocks have steeper fronts. Past 3,000 kilojoules per metre, the pulse goes on getting longer but its front does not, so the strike keeps its crack while its body gets deeper.

**Try it:** load "A few kilometres away", set the level mode to automatic, and generate at 100, then 3000, then 20000.

### Claps and rumbles

An element side-on to you is all at nearly the same distance, so its sound arrives together and is sharp. An element pointing at you has one end further away, so its sound is spread out. For an element of length L at angle A to your line of sight:

    spread in time = L * cos(A) / speed of sound

The same is true of the whole channel. Where a long stretch happens to be side-on, thousands of pulses arrive together and you hear a clap. Where it runs towards or away from you, they are strung out into a rumble.

## Stage 3: the journey through the air

### Spreading out

Sound pressure falls in proportion to distance. Twice as far means half the pressure, which is 6 decibels less.

### Getting longer

The pulse begins as a weak shock, and weak shocks stretch as they travel. The model uses this rule, with distance and radius in metres:

    stretch = 1 + 0.25 * ln(1 + distance / (100 * relaxation radius))

At 4 kilometres this is about 2, so the pulse is twice as long and its pitch is an octave lower. The logarithm means the stretching slows down with distance. This rule was chosen to give plausible pulse lengths. It is not a full solution of the shock equations.

### Absorption

**In the code:** `absorption`

The page `lessons/why-thunder-loses-its-crack.html` teaches this part step by step, with sounds.

Air turns some sound into heat, and takes far more from high frequencies than low ones. The program uses the international standard formula, ISO 9613-1, which depends on temperature and humidity.

At 18 degrees and 70 per cent humidity, after 4 kilometres:

- 125 Hz loses 1.4 decibels
- 500 Hz loses 10.5 decibels
- 2,000 Hz loses 35 decibels

This is the main reason distant thunder is a low rumble. Dry air absorbs even more: at 10 per cent humidity, 1,000 Hz loses 63 decibels over that distance instead of 18.

**Try it:** load "Close strike", set the level mode to automatic, and generate at 0.5 km, then at 10 km. Next, compare humidity 10 with humidity 90 at 4 km. That difference is smaller, and lies in the crackle at the top of the sound.

### The acoustic shadow

Air is normally cooler higher up, and sound travels more slowly in cooler air. This bends sound upwards, so sound from low parts of a distant channel passes over your head. The height of the silent zone is roughly:

    shadow height = distance^2 / (2 * radius of the curved path)

With the usual cooling of 6.5 degrees per kilometre, the radius is about 87 kilometres. The shadow is only 92 metres high at 4 kilometres, but 1,670 metres high at 17 kilometres. This is why you often see distant lightning without hearing it.

**Try it:** use "Inversion, carries far", then change the lapse rate from −4 to 6.5. Make sure the level mode is physical. The second is about 10 decibels quieter.

## Stage 4: joining the pulses together

This stage fixed the main fault in the earlier version, where each pulse could be heard separately.

### The main idea: convolution

The page `lessons/why-thunder-rolls.html` teaches this stage step by step, with sounds.

Clap your hands once in a large hall and record what comes back. That recording is the hall's **impulse response**, its answer to one very short sound.

Any sound can be treated as a long row of tiny claps, one per audio sample, each with its own strength. To hear that sound in the hall, start a copy of the impulse response at every sample, scale it by that sample's strength, and add all the copies. This is **convolution**.

In code, the direct method is two nested loops:

    for each input sample i
        for each impulse response sample j
            output[i + j] += input[i] * response[j]

For thunder that is hundreds of billions of multiplications. The **fast Fourier transform**, or FFT, gives a shortcut. It converts a signal into its list of frequencies. In that form, convolution becomes one multiplication per frequency. The program transforms both signals, multiplies them, and transforms back. That takes about a second.

### Turbulence

**In the code:** the part of `render` that uses `scTau` and `frac`

Moving pockets of warm and cool air scatter part of each pulse. The scattered part arrives late, by many slightly different routes.

The program convolves the sound with a short burst of random noise that dies away. The burst lasts longer for sound that has travelled further:

    fade time = turbulence * 22 milliseconds * sqrt(distance in km)

At 4 kilometres and turbulence 0.8, that is 35 milliseconds. Pulses only a few milliseconds long now overlap. More of the sound is scattered at greater distances and higher frequencies.

Why noise? The scattered copies arrive at so many unrelated times that nothing regular is left. Adding up many unrelated small effects gives random noise. In statistics this is the **central limit theorem**.

### The landscape

**In the code:** `buildEnvironment` and `applyEnvironment`

Ground, trees and hills also return sound. The program builds an impulse response for the landscape in four steps:

1. Scatter 3,000 patches of terrain at random around the listener, plus a few large features such as hill faces or walls.
2. For each one, work out how much further the sound travels by that route, and so how late and how weak it is.
3. Add a field for sound that has been scattered many times. It builds up slowly and then dies away slowly, with the high notes fading first.
4. This gives an amount of energy for each moment and each octave of pitch. Use it to shape random noise.

Estimating something by adding up many random samples, as in step 2, is called a **Monte Carlo method**.

The two ears get slightly different noise. Low notes stay almost the same in both ears, because their waves are much longer than the width of a head. High notes differ, and this gives a sense of space.

### Why the earlier reverb sounded artificial

The earlier version used eight delay lines that fed back into one another. This is a common way to imitate a room. In a room the delays are short and the echoes quickly become too dense to hear apart. To imitate a landscape, the delays were stretched to as much as 0.85 seconds, so each pulse came back as separate, regular echoes. Shaped noise has no fixed delays, so nothing repeats.

**Try it**

1. Load "A few kilometres away", and set turbulence and landscape reverberation to 0. You will hear separate cracks.
2. Set turbulence back to 0.8. Each crack becomes a softer burst.
3. Set landscape reverberation back to 1. The bursts join into rolling thunder.

Changing one control at a time keeps the same seed, so you are always hearing the same flash. Loading a preset keeps the seed too, along with everything else in the Output group. To hear a different flash every time, turn on "New seed each time" with Alt+R. Alt+A plays the last sound again.

## Stage 5: finishing

- A softened, slightly later copy of each pulse imitates the reflection from the ground.
- Sound from the left reaches the left ear slightly earlier and slightly louder.
- Frequencies below about 19 Hz are reduced, because they use up loudness without being heard.
- By default the level is physical: full digital volume stands for 120 decibels, so distant thunder is quiet. A very close strike can go over that limit, and its loudest moments are then squashed, which distorts them. Lower the output gain to avoid this.

## How the result was checked

The same measurements were made on real recordings and on the synthesizer. The scripts are in the `test` folder, and `test/README.md` explains each measurement and how to run them.

Three measurements for the preset "A few kilometres away", with one fixed seed:

- **Repetition score.** Looks for any part of the sound that repeats after 30 to 900 milliseconds. The earlier version scored 0.44 and this one 0.10. Most of the recordings score between 0.04 and 0.09.
- **Duration above the noise.** The earlier version gave 3 seconds and this one gives 11. The recordings run from 4 to 44 seconds, and the longest probably contains several flashes.
- **Level from 320 to 640 Hz, compared with the loudest octave.** The earlier version was 28 decibels down and this one is 14. The cleanest recording is 7 decibels down.

## What is physics and what is judgement

These parts follow established physics or simple geometry:

- arrival times and distances
- the relaxation radius
- air absorption
- the height of the acoustic shadow
- the arrival times of sound from the landscape

These parts are reasonable shapes with strengths chosen by judgement, or by comparison with recordings:

- how strong the turbulence effect is, and how it grows with distance
- how much sound each landscape returns, and for how long
- the pulse-stretching rule
- how much the strength varies along the channel
- how much weaker the sound is inside the acoustic shadow
- overall loudness, which is an estimate only

## Known weaknesses

- Above about 500 Hz it is still duller than most of the recordings.
- The distance to the flash is known for only one of the recordings, about 400 feet. Matches at other distances cannot be checked properly.
- The distant presets have not been compared with a recording known to be of distant thunder.
- There is no rain, wind, or reflection from the cloud.

## Further reading

- A. A. Few, "Power spectrum of thunder", Journal of Geophysical Research, volume 74, 1969. The source of the relaxation radius idea.
- H. S. Ribner and D. Roy, "Acoustics of thunder: a quasilinear model for tortuous lightning", Journal of the Acoustical Society of America, volume 72, 1982. Builds thunder from N-waves along a crooked channel.
- ISO 9613-1:1993, the standard for absorption of sound by the atmosphere.
