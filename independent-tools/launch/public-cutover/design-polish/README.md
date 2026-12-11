# Free Tools directory and tool design polish

Build using the exact live 140 release archive. The builder verifies its input fingerprint and all 683 listed assets, then produces a new output directory. Install parse5 7.3.0 as a build-only dependency, then run:

    node polish.cjs VERIFIED_BASE CANDIDATE

The changes form a single content rail: quick actions, workspace highlights, six recent additions, compact personal panels under search, categories, utilities, and the alphabetical index. The old standalone A–Z route remains available with the same index design. The enhanced directory still has native links and expandable sections without JavaScript. Existing favorite storage and opt-in history remain in place. All 230 toolkit pages receive the new shared stylesheet without changing the tool engines, data handling, canonical URLs, Cloudflare runtime settings, reference site navigation, or Home and HQventures.

The tested release fingerprint is captured in the candidate manifest. Roll back only the edge static Worker to its prior production version, 38e31570-fcba-40bc-8673-61823a58597e, if necessary.
