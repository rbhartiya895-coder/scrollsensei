import Image from "next/image";
import mascot from "@/assets/sensei-fox.webp";

export function SenseiMascot() {
  return (
    <div className="mascot-stage">
      <div className="mascot-halftone" aria-hidden="true" />
      <div className="mascot-burst" aria-hidden="true" />
      <Image
        className="mascot"
        src={mascot}
        alt="An orange-eared fox sensei peeking over an open book"
        sizes="(min-width: 860px) 360px, 240px"
        preload
      />
    </div>
  );
}
