import { createPortableServer } from "./portable-server.mjs";
import { round2, spatialDist } from "./spatial-paths.mjs";

const site = new URL("../"+spatialDist+"/", import.meta.url);
createPortableServer(site).listen(round2 ? 4238 : 4236, "127.0.0.1");
