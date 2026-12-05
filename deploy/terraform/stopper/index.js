// Deletes the server VM (with its disk) and its static IP when a budget notification
// says spend reached the budget. Safe to run again: anything already gone is skipped.
const functions = require("@google-cloud/functions-framework");

const { PROJECT, REGION, ZONE, INSTANCE, ADDRESS } = process.env;
const BASE = `https://compute.googleapis.com/compute/v1/projects/${PROJECT}`;

async function token() {
  const res = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" } },
  );
  return (await res.json()).access_token;
}

async function call(method, path) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${await token()}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// The wait endpoint returns when the operation is done or after about two minutes.
async function finish(op, scope) {
  let current = op;
  while (current.status !== "DONE") {
    current = await call("POST", `/${scope}/operations/${current.name}/wait`);
  }
  if (current.error) throw new Error(JSON.stringify(current.error));
}

functions.cloudEvent("stopOnBudget", async (event) => {
  const data = JSON.parse(Buffer.from(event.data.message.data, "base64").toString());
  if (data.costAmount < data.budgetAmount) return;

  const vm = await call("DELETE", `/zones/${ZONE}/instances/${INSTANCE}`);
  if (vm) await finish(vm, `zones/${ZONE}`);
  // Only free once the VM no longer uses it.
  const ip = await call("DELETE", `/regions/${REGION}/addresses/${ADDRESS}`);
  if (ip) await finish(ip, `regions/${REGION}`);
  console.log(
    `Deleted ${INSTANCE} and ${ADDRESS}: spent ${data.costAmount} of ${data.budgetAmount}`,
  );
});
