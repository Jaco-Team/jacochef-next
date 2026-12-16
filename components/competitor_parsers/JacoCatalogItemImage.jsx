import { Box } from "@mui/material";

export default function JacoCatalogItemImage({ item }) {
  if (!item.img_app) return null;

  return (
    <Box
      component="img"
      src={`https://mainimg.jacofood.ru/${item.img_app}_292x292.jpg`}
      alt={item.name}
      sx={{ width: 88, height: 88, objectFit: "contain", flexShrink: 0 }}
    />
  );
}
