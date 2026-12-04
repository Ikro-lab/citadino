import { ImageResponse } from "next/og";
import { BrandIcon, brandIconFonts } from "../brand-icon";

// Gerado uma vez no build: desenhar o PNG a cada pedido gasta CPU à toa.
export const dynamic = "force-static";

export async function GET() {
  return new ImageResponse(<BrandIcon size={512} />, {
    width: 512,
    height: 512,
    fonts: await brandIconFonts(),
  });
}
