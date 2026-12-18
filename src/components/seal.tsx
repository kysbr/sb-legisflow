import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The seal of the Municipality of Del Gallego. Decorative: the name is always
 * written next to it. The file was cropped from a photo of the seal; replace
 * public/brand/del-gallego-seal.png with the LGU's official file when the SB
 * Office provides one (same name, square, transparent corners).
 */
export function Seal({ className, preload }: { className?: string; preload?: boolean }) {
  return (
    <Image
      src="/brand/del-gallego-seal.png"
      alt=""
      aria-hidden="true"
      width={96}
      height={96}
      preload={preload}
      className={cn("size-11 shrink-0 rounded-full bg-white shadow-sm ring-1 ring-black/5", className)}
    />
  );
}
