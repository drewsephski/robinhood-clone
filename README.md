# Robinhood paper trading

This independent Expo project uses [Better Auth for Expo](https://better-auth.com/docs/integrations/expo) for paper trading sessions. The login route never connects to brokerage accounts.

## Get started

1. Install dependencies with pnpm and Node 24 or later.

   ```bash
   pnpm install
   ```

2. Create a private `.env.local` if it doesn't exist. Keep the secret stable across restarts.

   ```bash
   (umask 077 && printf 'BETTER_AUTH_SECRET=%s\nBETTER_AUTH_URL=http://localhost:8081\n' "$(openssl rand -hex 32)" > .env.local)
   ```

3. Run `pnpm auth:migrate`, then `npx @expo/agent-cli dev --web`. Open [Sign in](http://localhost:8081/login). Use **Create an account** to register a [web passkey](https://better-auth.com/docs/plugins/passkey) on localhost or HTTPS. Guest access works on web and native. Sessions last up to 30 days. Run `pnpm test:auth` to test guest access and revocation with a temporary database.

After the first sign-in, the welcome screen shows sample Gold benefits. Close and Continue both dismiss it for the account and open the investing dashboard. Choose **Account → What’s new** to replay it. All navigation stays inside the prototype.

The dashboard uses a fixed simulated trading session. Drag across the chart or focus it and use the left and right arrow keys to inspect values. Select a symbol in Search to add it to your watchlist. In **Predict**, choose outcomes and submit to see how your picks compare with simulated votes. Watchlists and submitted predictions are stored per account on the current device or browser. Run `pnpm test:market` to check balances and chart data.

## Authentication configuration

- Set `BETTER_AUTH_URL` to the exact web origin. Native development defaults to the Metro host. Set `EXPO_PUBLIC_AUTH_URL` to the reachable server origin for device builds. Rebuild after installing SecureStore or changing the `summit-preview` URL scheme.
- The API uses Node SQLite and a persistent directory at `~/.local/share/summit-preview`. Set `SUMMIT_DATA_DIR` to override it. Keep the directory outside the Metro project. Use the same directory for migrations and the server. For hosting, use a single Node instance with persistent storage, HTTPS and trusted client IP forwarding for rate limiting.

## Expo development

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
# robinhood-clone
