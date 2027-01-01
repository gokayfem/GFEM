# Workshop lighting asset

[Empty Workshop](https://polyhaven.com/a/empty_workshop) by Sergej Majboroda,
distributed by Poly Haven under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
[Poly Haven's asset license](https://polyhaven.com/license) permits redistribution.
The artwork is an indoor daylight panorama. The background faces the clerestory
windows, with a clear patch of wall behind the model.

## Original data

The [official file manifest](https://api.polyhaven.com/files/empty_workshop)
lists the [1K HDR file](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/empty_workshop_1k.hdr)
under `hdri["1k"].hdr`. The downloaded bytes are stored unchanged in
`web/assets/hall.hdr` and embedded in the offline bundle. The hosted site
downloads its own copy the first time a view uses it. The browser makes no requests
to Poly Haven when rendering.

| Property | Value |
| --- | --- |
| Original filename | `empty_workshop_1k.hdr` |
| Format | Radiance RGBE, RLE, 1024 × 512, equirectangular |
| Size | 1,719,455 bytes |
| MD5 from manifest | `288059ac470230c86ec3cb00d96de4bf` |
| SHA-256 computed locally | `16e32fda97c5b77b5e591d7cb1f8093e4336542385d7b04a69f772d2cd6c64cc` |

## Sampling

`uploadGFEMEnv(gl)` takes the base64 string `gfemEnvBytes` from the bundle
(or the bytes fetched by `loadGFEMEnv()` on the hosted site),
decodes RGBE into linear scene radiance and uploads all mip levels to one WebGL2
RGBA16F texture on the active unit. The caller owns this texture and binds it
to the unit assigned to the shader's `hall` sampler. The bottom of the panorama
is at v = 0. The longitude repeats and the poles clamp.

`hallLight(d, blur)` uses a unit camera-space direction with +Y up and −Z forward.
Set blur to zero for the sharpest view and increase it toward one for rough
reflections. The mip chain is a linear box-filter approximation to a rough
reflection. The source is distant and supplies no parallax, scene geometry or
measured lighting calibration. Apply exposure and tone mapping after sampling.

Run `node tests/browser/ui-media-env.cjs` to check the original file hashes, GPU upload,
average linear RGB and loss of high-frequency detail with blur. Append an
existing output directory to save inspection views of the decoded panorama,
camera background and rough reflection.
