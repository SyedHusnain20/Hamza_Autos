# Auto Parts Khata 1.0.0: release build

## What changed
- `.github/workflows/build.yml`: manual "Run workflow" button, opens the packaged app before uploading, installer kept 90 days.
- `scripts/smoke-packaged.mjs`: the packaged-app check (build server only).
- `build/icon.ico`: app icon ("HA" on the red cover).
- Version 1.0.0 in `package.json` and `package-lock.json`.
- Includes the UI polish from the last round.

## Get the installer
1. Copy these files over your repo folder (include the hidden `.github` folder), then:
```powershell
git add -A
git commit -m "chore(release): v1.0.0 with app icon, installer check and UI polish"
git push
```
2. GitHub > **Actions** > **build** > the newest run. Wait for the green tick.
3. Under **Artifacts**, download **AutoPartsKhata-installer**, unzip it and run the Setup .exe.

## Check on a Windows PC before handover
- Install, finish setup, choose the OneDrive and USB backup folders.
- Add an item, make a counter sale, print one A4 bill on the shop printer.
- Close and reopen: password is asked, data is there.
- Restore a backup once.
- Install the same .exe again: data must still be there.

## On the client's laptop
- The installer is not code-signed. If Windows shows "Windows protected your PC", press **More info**, then **Run anyway**.
- Data lives in `%APPDATA%\Auto Parts Khata`, separate from the program.
- Do not run `demo-data.mjs` for the client; the installer starts empty.
