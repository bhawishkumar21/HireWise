import * as h from "@/lib/candidates/api-handlers";

export async function POST(request: Request) {
  return h.uploadAvatar(h.selfScope(), request);
}

export async function DELETE() {
  return h.removeAvatar(h.selfScope());
}
