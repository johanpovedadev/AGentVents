const lionPlatformClient = require('./lionPlatformClient');

/**
 * El negocio de Johan en Lion Platform: "Lion" (20 dic 2026).
 *
 * En fácil: Lion Platform guarda cada negocio en su propia carpeta. La 1 es Mundo Helados (la primera que se creó),
 * así que el salón, la oficina y el reporte de referentes no deben trabajar ahí. Este módulo busca la carpeta "lion";
 * si no existe la crea, y si existe pero no tiene prendidas las redes (licencia SOCIAL), se las prende. Así nadie
 * tiene que hacerlo a mano en la pantalla.
 *
 * Técnico: resolución del tenant propio por slug (SOCIAL_TENANT_SLUG, por defecto "lion") con un seed idempotente
 * por la API de administración (POST /admin/tenants y PATCH /admin/tenants/{id}/products, solo SUPER_ADMIN, que es la
 * cuenta del agente). Si SOCIAL_TENANT_ID está en el .env manda ese número y no se toca nada.
 * Para recordarlo: "buscar por nombre, no por número".
 */

const NOMBRE = 'Lion';
const SLUG_POR_DEFECTO = 'lion';

async function tenantPropio({ env = process.env, client = lionPlatformClient } = {}) {
  const fijo = String(env.SOCIAL_TENANT_ID || '').trim();
  if (fijo) return { success: true, id: fijo, accion: 'del .env' };
  const slug = String(env.SOCIAL_TENANT_SLUG || SLUG_POR_DEFECTO).trim().toLowerCase();
  const lista = await client.listTenants();
  if (!lista.success) return { success: false, error: `No pude buscar el negocio "${slug}" en Lion Platform: ${lista.error}` };
  const negocio = (Array.isArray(lista.data) ? lista.data : []).find((t) => String(t.slug).toLowerCase() === slug);
  if (!negocio) {
    const creado = await client.createTenant({ name: slug === SLUG_POR_DEFECTO ? NOMBRE : slug, slug, products: ['SOCIAL'] });
    if (!creado.success) return { success: false, error: `No pude crear el negocio "${slug}" en Lion Platform: ${creado.error}` };
    return { success: true, id: String(creado.data.id), accion: 'creado' };
  }
  const productos = Array.isArray(negocio.products) ? negocio.products : [];
  if (!productos.includes('SOCIAL')) {
    const r = await client.updateTenantProducts(negocio.id, [...productos, 'SOCIAL']);
    if (!r.success) return { success: false, error: `No pude prender las redes (SOCIAL) en el negocio "${slug}": ${r.error}` };
    return { success: true, id: String(negocio.id), accion: 'licencia prendida' };
  }
  return { success: true, id: String(negocio.id), accion: 'ya estaba' };
}

module.exports = { tenantPropio, SLUG_POR_DEFECTO };
