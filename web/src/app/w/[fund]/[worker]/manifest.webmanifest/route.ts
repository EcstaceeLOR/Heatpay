type Context = { params: Promise<{ fund: string; worker: string }> };

/** Lets a worker put their own page on their home screen, which an iPhone needs before it allows alerts. */
export async function GET(_: Request, { params }: Context): Promise<Response> {
  const { fund, worker } = await params;
  if (!/^[1-9]\d{0,8}$/.test(fund) || !/^0x[0-9a-f]{40}$/i.test(worker)) return new Response(null, { status: 404 });
  const page = `/w/${fund}/${worker}`;
  const manifest = {
    id: page,
    name: "HeatPay",
    short_name: "HeatPay",
    start_url: page,
    scope: "/w/",
    display: "standalone",
    background_color: "#ffc21a",
    theme_color: "#ffdb73",
    icons: [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })),
  };
  return Response.json(manifest, { headers: { "content-type": "application/manifest+json" } });
}
