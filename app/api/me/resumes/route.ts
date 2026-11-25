import * as h from "@/lib/candidates/api-handlers";

export async function POST(request: Request) {
  return h.uploadResume(h.selfScope(), request);
}
