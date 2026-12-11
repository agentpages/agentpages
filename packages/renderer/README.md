# @agentpages/renderer

The `Renderer` of a Store of the [agentpages protocol](../../spec/agentpages.md). It takes pictures of pages in Chromium.

## The network of a page

`startProxy(network)` starts the HTTP proxy through which a browser makes every connection. For each one it looks the name up once, checks the address, and dials that address. A connection to an address that is not of the public internet, or that is one of this computer, is closed without an answer. A redirect is a new connection, and a browser that uses the proxy resolves no name itself, so neither a redirect nor a name that changes its address gets around the check. The one exception is the origin of the deployment and those under it, which are dialed on the loopback interface.
