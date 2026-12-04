import { ImageResponse } from "next/og";
import { BrandIcon, brandIconFonts } from "../brand-icon";

// Gerado uma vez no build: desenhar o PNG a cada pedido gasta CPU à toa.
export const dynamic = "force-static";

export async function GET() {
  return new ImageResponse(<BrandIcon size={192} />, {
    width: 192,
    height: 192,
    fonts: await brandIconFonts(),
  });
}
