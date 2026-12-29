"use client";

import { useEffect, useRef, useState } from "react";
import { Box } from "@mui/material";
import SmartphoneOutlined from "@mui/icons-material/SmartphoneOutlined";
import TabletMacOutlined from "@mui/icons-material/TabletMacOutlined";
import LaptopMacOutlined from "@mui/icons-material/LaptopMacOutlined";
import DesktopWindowsOutlined from "@mui/icons-material/DesktopWindowsOutlined";
import { JacoSegmentedTabs, uiColors, uiRadii } from "@/design-system/shared/ui";
import { pagePreviewDocument, renderPagePreview } from "./pagePreviewDocument";
import { usePagesStore } from "./usePagesStore";

const screens = [
  { width: 390, name: "Телефон", Icon: SmartphoneOutlined },
  { width: 768, name: "Планшет", Icon: TabletMacOutlined },
  { width: 1440, name: "Ноутбук", Icon: LaptopMacOutlined },
  { width: 1920, name: "Монитор", Icon: DesktopWindowsOutlined },
];

export function initialPreviewWidth() {
  if (typeof window === "undefined") return 1440;
  return window.innerWidth < 668 ? 390 : window.innerWidth < 991 ? 768 : 1440;
}

export function PreviewWidthTabs({ width, onChange }) {
  return (
    <JacoSegmentedTabs
      size="compact"
      aria-label="Ширина экрана в пикселях"
      value={width}
      onChange={(_, value) => onChange(value)}
      sx={{ width: { xs: "100%", sm: 372 } }}
      tabSx={{ px: 0.5, py: 1 }}
      items={screens.map(({ width, name, Icon }) => ({
        id: width,
        label: (
          <Box
            component="span"
            title={`${name}, ${width} px`}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.5,
              fontSize: "inherit !important",
            }}
          >
            <Icon fontSize="small" titleAccess={name} />
            {width}
          </Box>
        ),
      }))}
    />
  );
}

export function PageTextPreview({ width, layout }) {
  const item = usePagesStore((state) => state.item);
  const container = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [frameDocument, setFrameDocument] = useState(null);
  const scale = Math.min(1, availableWidth / width);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (frameDocument && item) return renderPagePreview(frameDocument, item, layout);
  }, [frameDocument, item, layout]);

  return (
    <Box
      ref={container}
      sx={{
        flex: 1,
        position: "relative",
        overflow: "hidden",
        bgcolor: uiColors.surfaceMuted,
        border: `1px solid ${uiColors.border}`,
        borderRadius: uiRadii.md,
      }}
    >
      {scale > 0 && (
        <iframe
          title="Предпросмотр текста на сайте"
          sandbox="allow-same-origin"
          referrerPolicy="no-referrer"
          srcDoc={pagePreviewDocument}
          onLoad={(event) => setFrameDocument(event.currentTarget.contentDocument)}
          style={{
            position: "absolute",
            top: 0,
            left: "50%",
            width,
            height: `${100 / scale}%`,
            border: 0,
            background: uiColors.surface,
            transform: `translateX(-50%) scale(${scale})`,
            transformOrigin: "top center",
          }}
        />
      )}
    </Box>
  );
}
