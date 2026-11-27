import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  const bars = [60, 110, 160, 110, 60];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#1e1b4b",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 22,
            width: 380,
            height: 200,
            borderRadius: 100,
            background: "#f59e0b",
            transform: "rotate(-35deg)",
          }}
        >
          {bars.map((h, i) => (
            <div
              key={i}
              style={{
                width: 26,
                height: Math.round(h * 1.0),
                borderRadius: 13,
                background: "#1e1b4b",
              }}
            />
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
