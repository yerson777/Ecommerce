import { EstadoProducto, ImagenPublica, ProductoPublico } from '../models/producto';

export type TamanoImagen = 'thumb' | 'medium' | 'large';

export function imagenPrincipal(producto: ProductoPublico): string | null {
  const principal = producto.imagenes.find((imagen) => imagen.es_principal);
  return principal?.url ?? producto.imagenes[0]?.url ?? null;
}

export function urlVariante(imagen: ImagenPublica, tamano: TamanoImagen): string {
  return imagen[`url_${tamano}`] ?? imagen.url;
}

export function imagenPrincipalVariante(producto: ProductoPublico, tamano: TamanoImagen): string | null {
  const principal = producto.imagenes.find((imagen) => imagen.es_principal) ?? producto.imagenes[0];
  return principal ? urlVariante(principal, tamano) : null;
}

export function esDisponible(producto: ProductoPublico): boolean {
  return producto.estado === 'disponible';
}

export function estadoTexto(estado: EstadoProducto): string {
  switch (estado) {
    case 'reservada':
      return 'Reservada';
    case 'vendida':
      return 'Vendida';
    default:
      return 'Disponible';
  }
}
