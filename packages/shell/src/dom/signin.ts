import { signIn } from "../session/signin.js";
import { createLive } from "./live.js";
import { maker } from "./make.js";

/** Takes the token out of the address, so that neither the history nor a copied address keeps it. */
const takeToken = ({ title, location: { hash, pathname } }: Document): string => {
  history.replaceState(null, title, pathname);
  return hash.slice(1);
};

/** Signs the viewer in with the token in the fragment of the document's address, and says in its body how that went. */
export const mountSignin = (document: Document): void => {
  const token = takeToken(document);
  const make = maker(document);
  const status = createLive(make, "status");
  const notice = make("div", { attributes: { "data-notice": "sign-in" }, children: [status.element] });
  document.title = "Sign in";
  document.body.append(make("header", { children: [make("h1", { children: ["agentpages"] })] }), make("main", { children: [notice] }));
  status.show("Signing in…");
  void signIn(document.location.origin, token).then(status.show);
};
