"""ComfyUI (FLUX.2 Klein 4B) asset generator. Run with ComfyUI's embedded python.
usage: gen.py [name-prefix ...] [--seed N] [--force]"""
import json, os, sys, time, uuid, urllib.request
from PIL import Image
import numpy as np
from scipy import ndimage

API = "http://127.0.0.1:8188"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "assets", "raw")
OUT = os.path.join(ROOT, "assets", "img")

STYLE = ("cute chunky 3D cartoon style for young children, glossy toy-like materials, "
         "thick rounded shapes, bright saturated colors, soft studio lighting, no text, no logo")
CUT = ", single object centered with margin, isolated on a solid flat pure magenta #FF00FF background, no floor, no shadow"

BOTS = {
    "police": "bright blue and white police car robot with a blue and red light bar, star shaped chest badge, round friendly cyan eyes",
    "fire":   "bright red and silver fire truck robot with a small ladder on the back, yellow flame chest emblem, round friendly eyes",
    "build":  "sunny yellow and black construction truck robot with a big shovel arm and drill, orange warning lamp, round friendly eyes",
}
VEH = {"police": "police car", "fire": "fire truck", "build": "construction dump truck"}

# name: (prompt, width, height, reference asset or None, cut background, max output size)
JOBS = {}
for k, d in BOTS.items():
    JOBS[f"robot_{k}"] = (f"An original heroic little transforming rescue robot, {d}, full body, standing pose facing the viewer, fists ready, {STYLE}{CUT}",
                          832, 1024, None, True, 720)
    JOBS[f"car_{k}"] = (f"Turn this robot into its vehicle mode: a cute chunky toy {VEH[k]} with the exact same colors and emblem, four big wheels, no arms, no legs, side view driving to the right, {STYLE}{CUT}",
                        1024, 768, f"robot_{k}", True, 620)
    JOBS[f"top_{k}"] = (f"A cute chunky toy {VEH[k]} with the exact same colors as the reference, seen from directly above, strict top-down bird's eye view, front of the vehicle pointing to the top of the image, {STYLE}{CUT}",
                        768, 1024, f"car_{k}", True, 440)

MON = {
    "m1": "a silly goofy junk monster made of dented tin cans, big googly eyes, grumpy but funny, not scary",
    "m2": "a silly goofy junk monster made of stacked rubber tires, big googly eyes, funny pout, not scary",
    "m3": "a silly goofy octopus monster made of old rusty pipes and hoses, big googly eyes, funny, not scary",
    "m4": "a silly goofy snowball monster wearing an old broken refrigerator as a body, big googly eyes, funny, not scary",
    "m5": "a silly goofy giant space vacuum cleaner king monster with a tiny crown, shiny cobalt blue and silver metal, big googly eyes, funny, not scary",
}
for k, d in MON.items():
    JOBS[k] = (f"{d}, full body facing the viewer, {STYLE}{CUT}", 960, 960, None, True, 640)

for k, d in {"puppy": "happy brown puppy", "rabbit": "happy white rabbit", "turtle": "happy green baby turtle",
             "penguin": "happy baby penguin", "alien": "happy little friendly teal alien with two antennae"}.items():
    JOBS[f"animal_{k}"] = (f"adorable {d} sitting and waving, big shiny eyes, {STYLE}{CUT}", 768, 768, None, True, 380)

for k, d in {"star": "a shiny golden energy star with a cute smile",
             "cone": "an orange traffic cone, seen from slightly above",
             "rock": "a round grey cartoon boulder, seen from slightly above",
             "box": "a wooden crate with metal corners, seen from slightly above"}.items():
    JOBS[k] = (f"{d}, game item, {STYLE}{CUT}", 640, 640, None, True, 260)

for k, d in {"city1": "a round green tree in a planter", "city2": "a small colorful toy house with a red roof",
             "forest1": "a big fluffy pine tree", "forest2": "a giant red mushroom with white dots",
             "beach1": "a palm tree", "beach2": "a striped beach umbrella",
             "snow1": "a pine tree covered in snow", "snow2": "a cheerful snowman",
             "space1": "a cluster of glowing cyan blue crystals", "space2": "a small ringed cartoon planet"}.items():
    JOBS[f"deco_{k}"] = (f"{d}, game scenery prop seen from slightly above, {STYLE}{CUT}", 640, 640, None, True, 300)

for k, d in {"city": "a cheerful toy city street plaza with colorful buildings and blue sky",
             "forest": "a sunny magical forest clearing with tall trees",
             "beach": "a bright tropical beach with turquoise sea and palm trees",
             "snow": "a snowy village with pine trees and soft falling snow",
             "space": "a moon base with colorful planets and stars in a deep blue sky"}.items():
    JOBS[f"bg_{k}"] = (f"Game background, {d}, wide empty flat ground in the lower third, no characters, no vehicles, {STYLE}",
                       1216, 1216, None, False, 1216)

JOBS["title"] = ("Three cute chunky transforming rescue robots posing together heroically: the blue police robot, the red fire robot and the yellow construction robot, "
                 "sunny toy city behind them, blue sky, empty sky space at the top, " + STYLE,
                 1216, 1216, ["robot_police", "robot_fire", "robot_build"], False, 1216)


def post(path, data):
    req = urllib.request.Request(API + path, json.dumps(data).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))


def upload(path):
    name = os.path.basename(path)
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="image"; filename="buribot_{name}"\r\nContent-Type: image/png\r\n\r\n').encode()
    body += open(path, "rb").read() + f"\r\n--{b}--\r\n".encode()
    req = urllib.request.Request(API + "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={b}"})
    return json.load(urllib.request.urlopen(req))["name"]


def workflow(prompt, w, h, refs, seed):
    g = {
        "m": {"class_type": "UNETLoader", "inputs": {"unet_name": "flux-2-klein-4b.safetensors", "weight_dtype": "default"}},
        "c": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "flux2"}},
        "v": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae.safetensors"}},
        "p": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["c", 0]}},
        "n": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["p", 0]}},
        "l": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
        "s": {"class_type": "Flux2Scheduler", "inputs": {"steps": 4, "width": w, "height": h}},
        "k": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "r": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
    }
    pos, neg = ["p", 0], ["n", 0]
    for i, ref in enumerate(refs):
        g[f"i{i}"] = {"class_type": "LoadImage", "inputs": {"image": ref}}
        g[f"sc{i}"] = {"class_type": "ImageScaleToTotalPixels", "inputs": {"image": [f"i{i}", 0], "upscale_method": "lanczos", "megapixels": 1.0, "resolution_steps": 1}}
        g[f"e{i}"] = {"class_type": "VAEEncode", "inputs": {"pixels": [f"sc{i}", 0], "vae": ["v", 0]}}
        g[f"rp{i}"] = {"class_type": "ReferenceLatent", "inputs": {"conditioning": pos, "latent": [f"e{i}", 0]}}
        g[f"rn{i}"] = {"class_type": "ReferenceLatent", "inputs": {"conditioning": neg, "latent": [f"e{i}", 0]}}
        pos, neg = [f"rp{i}", 0], [f"rn{i}", 0]
    g["g"] = {"class_type": "CFGGuider", "inputs": {"model": ["m", 0], "positive": pos, "negative": neg, "cfg": 1.0}}
    g["x"] = {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["r", 0], "guider": ["g", 0], "sampler": ["k", 0], "sigmas": ["s", 0], "latent_image": ["l", 0]}}
    g["d"] = {"class_type": "VAEDecode", "inputs": {"samples": ["x", 0], "vae": ["v", 0]}}
    g["o"] = {"class_type": "SaveImage", "inputs": {"images": ["d", 0], "filename_prefix": "buribot/a"}}
    return g


def run(graph):
    pid = post("/prompt", {"prompt": graph})["prompt_id"]
    while True:
        h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
        if pid in h:
            st = h[pid].get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError(json.dumps(st)[:2000])
            im = h[pid]["outputs"]["o"]["images"][0]
            q = urllib.parse.urlencode(im)
            return urllib.request.urlopen(f"{API}/view?{q}").read()
        time.sleep(0.5)


def cutout(img):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = np.minimum(r, b) - g                      # how magenta a pixel is
    bg_col = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    dist = np.sqrt(((a - bg_col) ** 2).sum(-1))
    keyish = (g < 0.5 * np.minimum(r, b)) & (np.abs(r - b) < 55) & (mag > 40)  # includes darker floor shadows
    cand = (dist < 90) | keyish
    lab, _ = ndimage.label(cand)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge)) | (dist < 45)     # outside + enclosed pure-key holes
    fg = ndimage.binary_opening(~bg, iterations=1)
    alpha = ndimage.gaussian_filter(ndimage.binary_erosion(fg, iterations=1).astype(np.float32), 0.8)
    near = ndimage.binary_dilation(bg, iterations=4)
    spill = np.where(near, np.clip(mag, 0, None), 0)  # despill magenta fringe
    a[..., 0] -= spill
    a[..., 2] -= spill
    out = Image.fromarray(np.dstack([np.clip(a, 0, 255), alpha * 255]).astype(np.uint8), "RGBA")
    box = out.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    return out.crop(box)


def main():
    args = sys.argv[1:]
    seed = 1234
    force = "--force" in args
    if "--seed" in args:
        i = args.index("--seed"); seed = int(args[i + 1]); del args[i:i + 2]
    pats = [a for a in args if not a.startswith("--")]
    os.makedirs(RAW, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    for n, (name, (prompt, w, h, ref, cut, size)) in enumerate(JOBS.items()):
        if pats and not any(name.startswith(p) for p in pats):
            continue
        raw = os.path.join(RAW, name + ".png")
        if force or not os.path.exists(raw):
            refs = [ref] if isinstance(ref, str) else (ref or [])
            refs = [upload(os.path.join(RAW, r + ".png")) for r in refs]
            t = time.time()
            open(raw, "wb").write(run(workflow(prompt, w, h, refs, seed + n)))
            print(name, f"{time.time() - t:.1f}s", flush=True)
        img = Image.open(raw)
        img = cutout(img) if cut else img.convert("RGB")
        img.thumbnail((size, size), Image.LANCZOS)
        img.save(os.path.join(OUT, name + ".webp"), quality=88, method=6)


if __name__ == "__main__":
    import urllib.parse
    main()
