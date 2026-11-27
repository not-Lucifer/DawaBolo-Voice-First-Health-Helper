import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
            gap: 7,
            width: 133,
            height: 70,
            borderRadius: 35,
            background: "#f59e0b",
            transform: "rotate(-35deg)",
          }}
        >
          {bars.map((h, i) => (
            <div
              key={i}
              style={{
                width: 9,
                height: Math.round(h * 0.3515625),
                borderRadius: 4,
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
