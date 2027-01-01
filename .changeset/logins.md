---
"@mapez/leaflet-wc": minor
---

Users can log in to ArcGIS servers, for the layers that need it:

- **The event `leaflet-login-needed`** tells that a server wants a login. It bubbles to the map, so the app can show its login form, or ignore it. The layer shows nothing until then, and the rest of the map works as usual.
- **`logIn(server, login)`** takes a username and a password, a token, a function that gives a token, or what the browser has. All layers on that server load with it, also those that are added later. It rejects when the password is wrong.
- **`logOut(server)`** ends it, and takes away what the layers show.

Logins are only in memory. A password is exchanged for a token if the server has those, and then forgotten.
