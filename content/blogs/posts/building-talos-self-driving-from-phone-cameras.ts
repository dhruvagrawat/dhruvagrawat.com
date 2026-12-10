import { defineBlog } from "@/content/define"

export default defineBlog({
  slug: "building-talos-self-driving-from-phone-cameras",
  title: "Building TALOS: Self-Driving From the Cameras You Already Have",
  description:
    "How I built TALOS, an open, camera-first autonomy stack: phones and dashcams as the car's eyes, a driving brain in Rust compiled to WebAssembly, and a 3D city simulator you can watch in your browser.",
  date: "2026-12-10",
  category: "Build log",
  tags: ["TALOS", "Rust", "WebAssembly", "Self-driving", "three.js", "Projects"],
  coverImage: "/projects/talos/cover.webp",
  body: `Most self-driving stacks start with a sensor roof that costs more than the car. I wanted to see how far you can get starting from the other end: the cameras people already own. A phone on the dashboard, a GoPro on the bumper, an old dashcam. That project is **TALOS**, and you can [watch it drive right now](https://talos.dhruvagrawat.com/apps/web/sim/).

![The TALOS simulator: a car drives itself through a city using only four virtual cameras](/projects/talos/cover.webp)

*A research project, not a product: TALOS is not certified for public roads and shouldn't control a real vehicle outside a closed course.*

## The idea in one paragraph

Any camera can join the car. You tell TALOS where it's mounted and what its field of view is, and it does the geometry. Every feed streams to an edge server called **TALOS Core**, which fuses them into one picture of the road, plans, and drives. A small, deterministic safety supervisor sits between the planner and the wheels and always has the last word. Finished rides go to a fleet server that builds a shared hazard map for the next ride.

## Four apps, one protocol

TALOS ships as a handful of small pieces that all speak the same protocol:

- **The simulator**, a procedurally generated three.js city with 36 intersections, traffic lights, crosswalks, pedestrians, day and night, and fog. Four virtual cameras feed the *real* brain, so the car only knows what it can see.
- **The driver app**, built on Leaflet and OpenStreetMap: search for an address or click the map, press Engage, and watch speed, planner mode, safety state and live camera thumbnails.
- **The camera node**, which turns any phone into one of the car's eyes. Pick a mount position, press Start streaming, and it sends frames, GPS, compass and accelerometer data.
- **Core and Fleet**, two Node.js services: Core is the edge brain with a 20 Hz control loop; Fleet stores ride reports and clusters hazards.

## Frames as bytes, not JSON

Phones on Wi-Fi or LTE share a narrow uplink, so the wire format matters. Images are never base64-encoded or wrapped in JSON. Each frame is a **24-byte header** (magic number, version, kind, sequence number, capture time, size) followed by the raw JPEG bytes.

Core keeps only the **newest** frame per camera. Stale frames are dropped, never queued, because a 300 ms-old image is worse than none when you're driving. On top of that a bandwidth allocator splits the uplink by how much each camera matters (front, then sides, then rear, then cabin) and tells each phone the frame rate, JPEG quality and resolution it can afford. It rebalances whenever a camera joins or leaves.

## Why the brain is in Rust

The first version of the driving brain was JavaScript, and it worked. But a control loop shouldn't pause for garbage collection, and I wanted the *same* code to run on the edge server and inside the browser simulator. So I rewrote it in Rust as one crate, \`talos-brain\`, with modules for the camera model, tracker, road graph, planner, safety supervisor and bandwidth budget, all behind a single \`tick()\` call.

It compiles to native code for Core and to WebAssembly for the browser. A full decision cycle takes **1–3 µs** natively. The JavaScript version didn't go away: it's the automatic fallback, it drives the simulator's background traffic, and parity tests hold it to the same decisions as Rust on every tick. CI builds the \`.wasm\` fresh and runs the Node tests against both the committed and the rebuilt binary.

## Watching the car think

The part I enjoy most is that you can *see* perception being wrong. Press **M** in the simulator and the big map shows ground truth (cars as white dots, people as yellow) next to what TALOS *believes* (orange boxes). Turn up the fog and detections drop out earlier and ranges get noisier, because the virtual cameras see the same fog you do.

Press **J** and a pedestrian steps into the road. The front camera boxes them, the tracker estimates their walking velocity, the planner predicts the paths will cross, and the car switches to **YIELD** and brakes smoothly. If something appears too close to stop comfortably, automatic emergency braking takes over. I go through the maths behind each of those steps in [From Pixels to Metres](/articles/talos-pixels-to-metres-camera-only-driving).

## Safety is a state machine

Every command passes through the supervisor: \`DISENGAGED → ENGAGED ⇄ DEGRADED → MRM → FAULT\`. Any driver input disengages instantly. Steering is rate-limited and acceleration is jerk-limited, but braking harder is never delayed. If a non-critical camera goes stale the car keeps going with a speed cap; if a critical camera goes silent for 400 ms, it performs a minimal-risk manoeuvre, a controlled stop in its lane, and latches \`FAULT\` until a human resets it.

## Try it

- **In your browser:** [talos.dhruvagrawat.com](https://talos.dhruvagrawat.com). The simulator runs the Rust brain as WebAssembly on your own machine.
- **Locally, with phones:** clone [the repo](https://github.com/dhruvagrawat/TALOS), run \`npm run dev\` to start Core and Fleet, and open the camera node on a phone on the same network.

Next on the list: better learned perception through the YOLO service in \`ml/serve\`, and using the fleet's ride memory to answer "what happened near here before?"
`,
})
