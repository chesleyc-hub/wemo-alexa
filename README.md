# Wemo plugs on Alexa without the Wemo app

Alexa can find Wemo plugs directly when they share a Wi-Fi with an Echo. No Wemo account, skill, server or subscription is needed afterward.

This worked with Wemo Mini plugs and Echo Dots. Other models may behave differently.

## Try this first (no software)

1. Put one Echo on the same Wi-Fi as your plugs: **Alexa app > Devices > your Echo > settings > Wi-Fi Network > Change**.
2. Say **"Alexa, discover devices"** and wait about a minute.
3. If the plugs appear, set timers in **More > Routines** and you are done.

If you would rather move the plugs to the Echo's Wi-Fi, use one of the scripts below. The new Wi-Fi must offer 2.4 GHz with WPA2.

## Move a plug with a PC

You need a PC with Wi-Fi and [Python](https://www.python.org/downloads/).

1. Download `wemo_move.py` from this page.
2. Run `python -m pip install pywemo`.
3. Hold the plug's button for about 5 seconds, until it blinks white and orange.
4. Join the plug's own Wi-Fi on the PC. It is named something like `Wemo.Mini.123`. "No internet" is normal.
5. In the folder with the script, run `python wemo_move.py`.
6. Enter the name and password of the Wi-Fi your Echo uses.
7. Put the PC back on your normal Wi-Fi and say **"Alexa, discover devices"**.

## Move a plug with an iPhone

`wemo_remote.js` runs in the free [Scriptable](https://apps.apple.com/us/app/-/id1405459188) app. It can also switch and rename plugs.

1. Copy all of `wemo_remote.js` into a new Scriptable script.
2. Hold the plug's button for about 5 seconds, until it blinks white and orange.
3. In **Settings > Wi-Fi**, join the plug's own Wi-Fi.
4. Run the script, tap **Choose a network**, and enter the password.
5. Join the new Wi-Fi on the iPhone, run the script again and tap **Find plugs**.

## Which addresses to change

| Address | Where | Change it? |
| --- | --- | --- |
| `192.168.1.50`, `192.168.1.51` | `wemo_remote.js` | Yes. They are examples. Use your own plugs' addresses, or tap **Find plugs**. |
| `10.22.22.1` | both scripts | No. Every Wemo plug uses it in setup mode. |

## Good to know

- Resetting a plug can erase its name. You can rename it in the Alexa app.
- If Alexa finds nothing, turn off "client isolation" or "AP isolation" for that Wi-Fi in your router.
- Passwords go only to the plug and are not saved.
- Hide your Wi-Fi name, IP addresses, serial numbers and setup codes before you post screenshots or open an issue.

Built with [pywemo](https://github.com/pywemo/pywemo). Not affiliated with Belkin or Amazon. Use at your own risk.
