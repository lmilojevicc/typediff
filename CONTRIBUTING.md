# Contributing to typediff

Thanks for wanting to help. typediff is maintained by one person, so the process is
kept small: open an issue, agree on the change, send a pull request.

## Before you start

- **Bugs:** open an issue with the steps, what you expected, and your browser. A
  share link (the address bar holds the whole comparison) is the fastest repro.
- **Features and larger changes:** open an issue first and describe the problem
  you want solved. A short conversation up front saves a pull request that can't be
  merged.
- **Small fixes** (typos, an obvious bug with a one-line cause): a pull request on
  its own is fine.

## Setting up

You need [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

## Sending a change

1. Fork the repo and create a branch from `main`.
2. Make the change. Keep it focused: one pull request, one purpose.
3. Run the same checks CI runs:

   ```bash
   bun run check:all   # types, lint, dead code, house rules
   bun test
   bun run build
   ```

4. Open a pull request against `main` and fill in the template. Include a screenshot
   or a short recording for anything visible.

`main` is protected: every change lands through a pull request with green checks,
and is squash-merged, so the pull request title becomes the commit message. Use the
same style as the history: `feat: …`, `fix: …`, `docs: …`, `style: …`, `chore: …`.

## House style

- Preact, TypeScript and plain CSS. No new runtime dependency without an issue first.
- Comments say *why*, not what.
- Motion respects `prefers-reduced-motion`, and the interface works in light and
  dark, on desktop and phone.
- Fonts keep the licence their source publishes; see [LICENSES.md](LICENSES.md).

## Licence

typediff is licensed under the [GNU General Public License v3.0 or later](LICENSE).
By contributing, you agree that your contribution is licensed under the same terms.
