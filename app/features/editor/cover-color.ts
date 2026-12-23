export async function extractDominantColor(imageUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context not available"));
          return;
        }

        // Resize for performance (sample smaller image)
        const maxSize = 100;
        const scale = Math.min(maxSize / img.width, maxSize / img.height);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Sample pixels (every 5th pixel for performance)
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = imageData.data;
        const colorCounts: Record<string, number> = {};
        const sampleStep = 5;

        for (let i = 0; i < pixels.length; i += sampleStep * 4) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          const a = pixels[i + 3];

          // Skip transparent pixels
          if (a < 128) continue;

          // Quantize colors to reduce color space (group similar colors)
          const qr = Math.round(r / 10) * 10;
          const qg = Math.round(g / 10) * 10;
          const qb = Math.round(b / 10) * 10;
          const colorKey = `${qr},${qg},${qb}`;

          colorCounts[colorKey] = (colorCounts[colorKey] || 0) + 1;
        }

        // Find most common color
        let maxCount = 0;
        let dominantColor = "255,255,255"; // Default to white

        for (const [color, count] of Object.entries(colorCounts)) {
          if (count > maxCount) {
            maxCount = count;
            dominantColor = color;
          }
        }

        // Convert to hex
        const [r, g, b] = dominantColor.split(",").map(Number);
        const hex = `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;

        // Lighten the color for better readability (blend with white)
        const lightenFactor = 0.85; // 85% original + 15% white
        const lightR = Math.round(
          r * lightenFactor + 255 * (1 - lightenFactor)
        );
        const lightG = Math.round(
          g * lightenFactor + 255 * (1 - lightenFactor)
        );
        const lightB = Math.round(
          b * lightenFactor + 255 * (1 - lightenFactor)
        );
        const lightHex = `#${[lightR, lightG, lightB].map((x) => x.toString(16).padStart(2, "0")).join("")}`;

        resolve(lightHex);
      } catch (error) {
        reject(error);
      }
    };

    img.onerror = () => {
      reject(new Error("Failed to load image"));
    };

    img.src = imageUrl;
  });
}
