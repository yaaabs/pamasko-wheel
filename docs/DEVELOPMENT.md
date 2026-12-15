# Pamasko Wheel development

Internal setup and testing reference. For the product overview, see [Pamasko Wheel](../README.md).

## Choosing a project

Run mobile commands at the repository root. `npm run web` starts the Expo browser preview.
The [marketing website](../website/README.md) has its own npm installation and static build.
Use Node 22.23.4 or newer in the Node 22 series to work on both.

```sh
npm --prefix website ci
npm --prefix website run dev
npm --prefix website run verify
```

## Mobile development

Use Node 22.13 or later in the Node 22 series and npm. Install an Expo Go version compatible with SDK 58 on your Android device.

```sh
npm ci
npm run start:lan
```

Connect the phone and computer to the same local network and scan the QR in Expo Go. For a connection through Expo's tunnel service, sign in to Expo CLI and run `npm run start:tunnel`. Share the temporary tunnel link with your testers. [Expo development server guide](https://docs.expo.dev/get-started/start-developing/)

| Command | Use |
| --- | --- |
| `npm start` | Start Metro in Expo Go mode. |
| `npm run start:lan` | Start Expo Go over the local network with a fresh Metro cache. |
| `npm run start:tunnel` | Start Expo Go over a temporary Expo tunnel. |
| `npm run start:dev` | Connect an installed development build to Metro. |
| `npm run android` · `npm run ios` | Reopen Expo Go on a device or simulator. |
| `npm run web` | Start the web development entry point. |
| `npm run verify` | Run ESLint, TypeScript and Jest. |
| `npm run check:dependencies` | Check Expo SDK dependency compatibility. |

## Testing and Android previews

`npm run verify` covers draw selection, inventory, session recovery, and UI behavior. Storage tests run the production SQL against temporary SQLite databases using Node. GitHub Actions runs the dependency and test checks on pushes to `main` and pull requests. The Android smoke flows live in [`.maestro/`](../.maestro/).

The EAS `preview` profile produces a standalone APK for internal Android testing. Expo Go is the easiest way to try the source locally. Physical-device acceptance for the standalone build is in progress. Local testing focuses on Android. App data is stored on the device, so uninstalling the app or clearing its data can erase saved sessions. There is no cloud backup or synchronization.

## Third-party assets

The Expo template notice, font and symbol licenses, and sound attribution are included. Licensing for the original Pamasko Wheel code is pending the owner's decision. [Third-party notices](../THIRD-PARTY-NOTICES.md)
