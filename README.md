# VendID — SDK & samples

Read the **MRZ** of passports and ID cards, verify the **NFC chip**, and match the **face** — in the browser,
on the device, or on your server. Clean JSON, nothing stored, EU.

- **Live demo & keys:** https://vend-id.com/sdk
- **API reference:** https://vend-id.com/sdk/docs
- **Free tier:** 100 successful scans a month, no card.

## What's here

| Folder | What it is |
|---|---|
| [`browser/`](browser/) | The one-tag MRZ drop-in (`mrz.js`) + a minimal example page |
| [`api/`](api/) | Call the server API from curl, Node and Python |
| [`android/`](android/) | The sideload demo app + how to request the native SDK |

## Quickstart — browser, 30 seconds

```html
<script src="https://vend-id.com/sdk/mrz.js"></script>
<button onclick="scan()">Scan passport</button>
<script>
  async function scan() {
    const r = await VendIdMrz.open({ key: 'YOUR_KEY' });
    console.log(r.surname, r.given_names, r.document_number, r.birth_date);
  }
</script>
```

No passport handy? The overlay's **"Use the specimen"** reads the ICAO test document.

## Quickstart — server API

```bash
curl -o passport.jpg https://vend-id.com/sdk/specimen.jpg
curl https://vend-id.com/v1/mrz \
  -H "Authorization: Bearer YOUR_KEY" \
  -F image=@passport.jpg
```

Returns the MRZ fields with their check digits as JSON. More in [`api/`](api/).

## Deployment modes

Pick where each step runs — the client (nothing leaves the device), our EU API, or **your own servers**.

| Capability | Browser (local) | Mobile SDK (on-device) | Server API | Your infrastructure |
|---|:---:|:---:|:---:|:---:|
| MRZ scan | ✓ | ✓ | ✓ | ✓ |
| Chip (NFC) read + Passive Authentication | — | ✓ | — | ✓ |
| Liveness | ✓ | ✓ | ✓ | ✓ |
| Kiosk (turnkey) | — | — | — | ✓ |

## Privacy

In the browser and on-device SDKs the image **never leaves the device** — only the fields you ask for.
The server API reads the frame in memory in the EU and stores nothing. Prefer full control? Run the whole
engine on **your own cloud (any CPU or GPU)**.

## Pricing

Three tiers. Pricing is **per action, same price in every mode** — the SDK you pick (browser, on-device or
server) is only the privacy level, never the price.

| Tier | What you get |
|---|---|
| **Free** | $10 of usage every month, no card. |
| **Pay as you go** | Per action: **MRZ €0.01 · chip read €0.10 · liveness €0.10**. No monthly fee. |
| **Enterprise** | White-glove: integration help, volume pricing, and the engine running on **your own servers (any CPU or GPU)**. → https://vend-id.com/sdk |

## License

The **sample code** in this repository is MIT (see [`LICENSE`](LICENSE)). The hosted API, the native
on-device SDK and the kiosk solution are commercial products with their own terms.

---

VendID by Späti to GO KG, Vienna, Austria · [Imprint](https://vend-id.com/sdk/imprint) ·
[Privacy](https://vend-id.com/sdk/privacy) · [Security](https://vend-id.com/sdk/security)
