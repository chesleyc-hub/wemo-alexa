"""Move a Wemo plug to another Wi-Fi without the Wemo app.

1. python -m pip install pywemo
2. Hold the plug's button about 5 seconds, until it blinks white and orange.
3. Join the plug's own Wi-Fi (like Wemo.Mini.123) on this PC.
4. python wemo_move.py
"""
import getpass

import pywemo

# Do NOT change this. It is the factory setup address of every Wemo plug,
# not an address on your home network.
SETUP_ADDRESS = "10.22.22.1"

url = pywemo.setup_url_for_address(SETUP_ADDRESS)
if not url:
    raise SystemExit("No plug found. Join the plug's own Wi-Fi first, then try again.")
plug = pywemo.discovery.device_from_description(url)
print("Connected to", plug.name)

ssid = input("Wi-Fi your Echo uses: ").strip()
password = getpass.getpass("Password (stays hidden): ")

# Plugs differ in how they expect the password, so try each way.
for options in ({},
                {"_encrypt_method": 2, "_add_password_lengths": False},
                {"_encrypt_method": 1, "_add_password_lengths": True}):
    try:
        plug.setup(ssid=ssid, password=password, timeout=25, **options)
        print("Done. The plug joined", ssid)
        break
    except Exception as error:
        print("Result:", error)
        if "lost device" in str(error):
            print("The plug has probably joined. Check that its light stopped blinking.")
            break
