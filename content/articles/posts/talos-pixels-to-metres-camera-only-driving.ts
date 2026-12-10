import { defineArticle } from "@/content/define"

export default defineArticle({
  slug: "talos-pixels-to-metres-camera-only-driving",
  title: "From Pixels to Metres: How a Camera-Only Car Sees and Drives",
  description:
    "The maths inside TALOS, step by step: turning a 2D detection box into a distance with one camera, fusing several cameras into one world, routing with A*, steering with pure pursuit, and braking with the Intelligent Driver Model.",
  date: "2026-12-10",
  category: "Engineering",
  tags: ["TALOS", "Computer vision", "Robotics", "Path planning", "Self-driving"],
  coverImage: "/projects/talos/cover.webp",
  body: `A camera gives you a flat picture. A car needs to know that the thing in front is a person, 14 metres away, walking left at 1.3 m/s. This article walks through how [TALOS](/blogs/building-talos-self-driving-from-phone-cameras), my camera-first driving stack, gets from one to the other, using only ordinary cameras and no lidar. Each step is a small piece of geometry or control theory, and none of them needs a neural network except the detector at the very start.

*TALOS is a research project. Nothing here is certified for public roads.*

## 1. Pixels to metres with one camera

Each camera is modelled as a **pinhole**, described by its image size, horizontal field of view and how it's mounted on the car (position, yaw and pitch). The focal length in pixels follows from the field of view:

\`\`\`text
fx = (W / 2) / tan(fov / 2)      fy = fx      (cx, cy) = image centre
\`\`\`

For any pixel \`(u, v)\` you can then draw a ray out of the camera: forward 1, right \`(u − cx)/fx\`, down \`(v − cy)/fy\`. Rotate it by the mount's pitch and yaw and it's a ray in the car's frame.

Here's the key observation. A detector gives you a box around a car or a person, and **the bottom edge of that box is where the object touches the road**. If the road is roughly flat, you can intersect the ray through the bottom-centre pixel with the ground plane:

\`\`\`text
t = mount_height / ray.down       point = mount + t · ray
\`\`\`

That one line turns a single phone into a usable range sensor. In tests it places a car 20 m ahead to within a few centimetres. It gets worse with distance, because near the horizon one pixel covers many metres, so later stages treat far detections as less certain.

When the bottom of the box is cut off by the edge of the image (the object is very close), there's a fallback: objects have known real heights (a car is about 1.5 m, a person 1.7 m, a bus 3.2 m), so \`depth = fy · H / box_height_px\`.

## 2. Many cameras, one world

A car might have a front phone, two side cameras and a rear dashcam, and their views overlap. The tracker turns every detection into world coordinates using the car's pose, then:

1. **Merges duplicates.** Two observations of the same class closer than 1.5 m plus 4% of their range are the same object; the merged position leans towards the closer, more accurate camera.
2. **Associates** each observation with an existing track by nearest neighbour, with a gate that widens with range (for the reason above) and treats car, truck and bus as one family so a misclassification doesn't split a track.
3. **Estimates velocity by least squares** over about 0.9 s of raw observations. Differencing two noisy monocular positions gives wild velocities; fitting a line through a short history is far steadier.
4. **Manages lifecycles.** A track is confirmed after two hits and dropped after 600 ms unseen. Only well-established tracks (five or more hits) are allowed to trigger predicted-crossing behaviour, so one bad frame can't slam the brakes.

That velocity estimate is what lets the planner tell a pedestrian standing at the kerb from one who is about to step out.

## 3. Where to go: A* and a lane path

The road network is a graph of intersections and roads, each with a speed limit, and routing is **A\\*** on travel time. Two details matter for a real car: the route starts on the road segment the car is already on, and it never asks for an immediate U-turn.

The route then becomes a **lane path**: the centre line is offset into the right-hand lane, corners are rounded with Bézier curves, and stop lines and per-segment speed limits are marked along it. The path supports fast "where am I along it?" queries, so each control tick is cheap.

## 4. Steering: pure pursuit

Pure pursuit is old, simple and very hard to beat. Pick a point on the path some distance ahead, and steer along the circular arc that passes through it. The look-ahead grows with speed so the car doesn't weave at 50 km/h:

\`\`\`text
Ld = clamp(2.5 + 0.6·v, 4, 22) m
κ  = 2·y / (x² + y²)          steer = atan(wheelbase · κ)
\`\`\`

where \`(x, y)\` is the look-ahead point in the car's frame and \`κ\` the curvature of the arc.

## 5. Speed: one model, many "virtual leads"

For speed, TALOS uses the **Intelligent Driver Model** (IDM), a car-following model from traffic science that produces smooth, human-like acceleration:

\`\`\`text
a  = a_max · [ 1 − (v/v0)^4 − (s*/gap)^2 ]
s* = s0 + v·T + v·Δv / (2·√(a_max·b))
\`\`\`

The neat trick is that *everything* that should slow the car is expressed as a **virtual lead**, a pretend vehicle with a gap and a speed:

- a real vehicle ahead in our lane;
- a pedestrian in the lane corridor, with a wider margin;
- an object whose constant-velocity prediction **enters our lane within 3.5 s** near where we'll be (this is the jaywalker case);
- the stop line of a red or yellow light (yellow is only run if stopping would need more than 1.3× comfortable braking);
- the end of the route.

IDM runs against every virtual lead and the most cautious answer wins. That's also how the HUD knows which mode to show: \`FOLLOW\` for a car, \`YIELD\` for a pedestrian, \`STOP_SIGNAL\` for a light, \`ARRIVING\` near the destination.

The target speed itself is the smallest of the cruise speed, the road's limit and a **curve limit** \`√(a_lat_max / κ)\`, propagated backwards along the path so the car slows *before* a bend instead of in it. An intersection whose light can't be seen caps speed at 6 m/s (\`CAUTION\`), and the last seen light state is remembered for about two seconds so a flickering detection never releases a car waiting at a red.

## 6. When smooth isn't enough: AEB

If the time to collision with any lead, \`gap / closing speed\`, drops below **1.6 s**, the planner stops being polite and commands maximum braking (8 m/s²). The event is logged and uploaded to the fleet's hazard map, so the next car through that spot knows something happened there.

## 7. The supervisor has the last word

Nothing above talks to the wheels directly. Every command passes through a small, deterministic **safety supervisor**: steering is rate-limited, increases in acceleration are jerk-limited, braking harder is never delayed, and any driver input disengages immediately. If a critical camera goes quiet for 400 ms it performs a controlled stop in lane and stays stopped until a human resets it.

That separation is the design choice I'd keep in any version of this: perception and planning can be clever, even learned, but the thing that can always stop the car should be small enough to reason about completely.

## Try it

Everything here runs in your browser in the [TALOS simulator](https://talos.dhruvagrawat.com/apps/web/sim/), with the Rust brain compiled to WebAssembly. Press **M** to compare ground truth with what the car believes, **J** to send a pedestrian into the road, and turn up the fog to watch ranging degrade. The source is on [GitHub](https://github.com/dhruvagrawat/TALOS).
`,
})
