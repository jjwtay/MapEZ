import {
  definePlugin,
  type PluginFactory,
  type PluginMessage,
  type RenderRequest,
} from "@wms-ts/worker/plugin";
import type { Report, ReportsContract } from "../types.js";

/** Half the width of a square, in pixels of the page. */
const HALF_SQUARE = 5;
const CRS = "EPSG:3857";
const EARTH_RADIUS = 6378137;
const RADIANS = Math.PI / 180;

/** A report, and where it is in web mercator. */
interface Placed {
  readonly report: Report;
  readonly x: number;
  readonly y: number;
}

function place(report: Report): Placed {
  return {
    report,
    x: EARTH_RADIUS * report.lng * RADIANS,
    y: EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + (report.lat * RADIANS) / 2)),
  };
}

/** Where the square of a report is on an image, in pixels of the image. */
function squareOf({ x, y }: Placed, { bbox, width, height, pixelRatio }: RenderRequest) {
  const [west, south, east, north] = bbox;
  const half = HALF_SQUARE * pixelRatio;
  return {
    left: ((x - west) / (east - west)) * width - half,
    top: ((north - y) / (north - south)) * height - half,
    size: 2 * half,
  };
}

/** Whether a message, which can be one to any plugin, is one of ours. */
function isOurs(message: PluginMessage): message is ReportsContract["messages"] {
  return ["reports:add", "reports:add-many", "reports:clear"].includes(message.type);
}

/** Draws each report as a square, and says which one is at a pixel. */
export const reportsPlugin: PluginFactory<ReportsContract> = definePlugin<ReportsContract>(
  (host, { name }) => {
    /** The oldest first. */
    let reports: Placed[] = [];
    /** How far a square reaches from its report, in meters, on the smallest scale drawn so far. */
    let reach = 0;

    function add(added: readonly Report[]): void {
      let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const report of added) {
        const placed = place(report);
        reports.push(placed);
        west = Math.min(west, placed.x);
        south = Math.min(south, placed.y);
        east = Math.max(east, placed.x);
        north = Math.max(north, placed.y);
      }
      if (added.length > 0) {
        const bbox = [west - reach, south - reach, east + reach, north + reach] as const;
        host.invalidate({ layer: name, crs: CRS, bbox });
      }
    }

    return {
      layers: () => [{ kind: "Layer", Name: name, Title: "Reports", queryable: true, CRS: [CRS] }],
      render(request) {
        const { bbox, width, height, pixelRatio } = request;
        const [west, south, east, north] = bbox;
        const metersPerPixel =
          Math.max((east - west) / width, (north - south) / height) * pixelRatio;
        reach = Math.max(reach, HALF_SQUARE * metersPerPixel);

        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext("2d");
        for (const placed of reports) {
          const { left, top, size } = squareOf(placed, request);
          if (context && left < width && top < height && left + size > 0 && top + size > 0) {
            context.fillStyle = placed.report.color;
            context.fillRect(left, top, size, size);
          }
        }
        return canvas;
      },
      infoFormats: ["application/json"],
      featureInfo(request) {
        const x = request.i + 0.5;
        const y = request.j + 0.5;
        const hit = reports.filter((placed) => {
          const { left, top, size } = squareOf(placed, request);
          return x >= left && x < left + size && y >= top && y < top + size;
        });
        return hit.at(-1)?.report;
      },
      onMessage(message) {
        if (!isOurs(message)) {
          return;
        }
        switch (message.type) {
          case "reports:add":
            add([message.report]);
            break;
          case "reports:add-many":
            add(message.reports);
            break;
          case "reports:clear":
            reports = [];
            host.invalidate({ layer: name });
            break;
        }
      },
    };
  },
);
