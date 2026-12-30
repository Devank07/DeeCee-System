// Real photos and videos of Dee Cee installations, served from the company's Cloudinary account
// (the same files the old website used). Sizes and formats are chosen per use with Cloudinary URLs.
const CL = 'https://res.cloudinary.com/dknsjvavr/';
// Enhancement, done by Cloudinary as it delivers each file: auto-improve for indoor light, a little colour, a light
// sharpen for photos; colour and contrast for videos. If Cloudinary ever refuses one of these, the page falls back to
// the plain file (see plain() and the error handler in site.js), so nothing goes missing.
export const ENH_IMG = 'e_improve:indoor:50/e_vibrance:15/e_sharpen:60/';
export const ENH_VID = 'e_saturation:12/e_contrast:8/';
export const plain = (u) => String(u).replace(ENH_IMG, '').replace(ENH_VID, '');
export const img = (p, w = 800, h = 1000, extra = '') => `${CL}image/upload/c_fill,g_auto,w_${w},h_${h}${extra ? ',' + extra : ''}/${ENH_IMG}q_auto,f_auto/${p}.jpg`;
export const imgBig = (p, side = 1600) => `${CL}image/upload/c_limit,w_${side},h_${side}/${ENH_IMG}q_auto,f_auto/${p}.jpg`;
export const vid = (p, w = 720) => `${CL}video/upload/${ENH_VID}q_auto,vc_auto,w_${w}/${p}.mp4`;
export const poster = (p, w = 720, h = 1280) => `${CL}video/upload/so_1,c_fill,w_${w},h_${h}/${ENH_IMG}q_auto,f_auto/${p}.jpg`;

// tags: cabin, ceiling, door, glass, floor, panel, special
export const PHOTOS = [
  ['v1753256349/5b2d22b0-cff3-4738-8849-ef8ffdf11e19_qeeell', 'Open cabin with etched back wall and inlaid floor', 'cabin'],
  ['v1753824905/WhatsApp_Image_2025-07-29_at_17.04.45_1_rfsd1t', 'Custom stone floor with a carved medallion', 'floor'],
  ['v1753824901/WhatsApp_Image_2025-07-29_at_17.04.42_1_f29mrj', 'Mirror-finish cabin with dark marble', 'cabin'],
  ['v1753824905/WhatsApp_Image_2025-07-29_at_17.04.41_xek5ir', 'Gold landing doors set in a stone wall', 'door'],
  ['v1753824910/WhatsApp_Image_2025-07-29_at_17.05.04_3_vobcsi', 'Three-side glass capsule lift', 'glass'],
  ['v1753256341/998c63a4-f01d-4b86-9ac2-d2ea23361d84_d11q8y', 'Mandala floor tile with Greek-key border', 'floor'],
  ['v1753824903/WhatsApp_Image_2025-07-29_at_17.04.44_3_ceiltr', 'Compact service lift cabin', 'special'],
  ['v1753256339/5147afa2-56e6-4a4f-bdc9-85475778726b_mootgt', 'Floral backlit ceiling with spotlights', 'ceiling'],
  ['v1753256344/38d2c9a1-bdf8-4ebc-a13a-74603a2e869a_gpglwb', 'Geometric star ceiling in a gold cabin', 'ceiling'],
  ['v1753256352/00c7c497-4257-4cc2-ac98-0d7918e3965a_gfovv1', 'Backlit floral ceiling panel', 'ceiling'],
  ['v1753256348/8c3ee88b-84f6-42fd-aa62-350478bd3e6c_lqrw93', 'Sunburst ceiling with four spotlights', 'ceiling'],
  ['v1753256338/b7a02185-f93f-4949-bea9-9dc97ada8795_x0j2ey', 'Square LED frame ceiling', 'ceiling'],
  ['v1753256337/aa70b623-6962-4878-af4c-9896336cd3cd_fv3cl3', 'Wheelchair platform lift', 'special'],
  ['v1754392460/WhatsApp_Image_2025-07-30_at_16.07.33_1_ut0lny', 'Home lift cabin with panelled white walls', 'cabin'],
  ['v1754392460/WhatsApp_Image_2025-07-30_at_16.07.32_1_nczwxx', 'Home lift entrance in a white hallway', 'door'],
  ['v1753256352/0c04381e-560e-4709-8519-c5298d7e0483_ea5k2u', 'Dee Cee panel with fingerprint access', 'panel'],
  ['v1753256351/2d502609-aeee-4be2-a91d-2d041083c226_yvsxcf', 'Wide white cabin with handrails', 'cabin'],
  ['v1753256337/be7fd563-c9f2-430c-97c8-761f7c808630_clnbay', 'Bronze reflective doors with glass', 'door'],
  ['v1753256340/5062a85f-f33b-4d5a-8c3c-05804577980d_cy2o6r', 'Open entrance to a white cabin', 'cabin'],
  ['v1753256343/40c8fc99-b002-4117-9a8b-e0b7b75c22e0_qhisdp', 'Reflective glass door with a gold frame', 'door'],
  ['v1753256347/8d583585-5de0-4071-ab39-700c0ce6cf56_i0aunv', 'Glass lift with a gold frame and wood floor', 'glass'],
  ['v1753256349/5e2a4f67-7bf3-4064-8398-ca40ee6f2614_ssbtqz', 'Steel doors with vision panels', 'door'],
  ['v1753824963/WhatsApp_Image_2025-07-29_at_17.05.05_1_pdq2ls', 'Carved mandala ceiling over a steel cabin', 'ceiling'],
  ['v1753256344/28e51d06-3177-41c4-b1b8-9cd79a4e3935_s2cvkf', 'Champagne-gold cabin with ceiling light', 'cabin'],
  ['v1753256345/9ecbe436-5ae4-4ae1-b42a-bf977033236c_f3ykty', 'Etched gold doors with backlit panels', 'door'],
  ['v1753256347/8ad427af-0443-4e8b-a6af-55a4b8d20945_h1etcn', 'Brushed steel cabin with handrail', 'cabin'],
  ['v1753256354/e19725d9-7a00-456e-8f3a-4a0af93083ca_oswcza', 'Gold cabin under a lattice dome ceiling', 'ceiling'],
  ['v1753256355/c708ee05-a1aa-4c56-9b86-817d85523f1a_lthehs', 'Gold cabin with wooden floor', 'cabin'],
  ['v1753256356/ce657fa6-9e90-4808-a311-1758eb4d6b0e_hqhojy', 'Golden framed entrance', 'door'],
  ['v1753256357/c41aaba8-1106-45ea-8d06-e82ea8277f89_cbkmyz', 'Striped mirror panels and a medallion floor', 'cabin'],
].map(([p, alt, tag]) => ({ p, alt, tag }));
export const P = (i) => PHOTOS[i];

export const VIDEOS = {
  goldHall: 'v1753825338/WhatsApp_Video_2025-07-29_at_17.04.38_obvyue',
  goldCabin: 'v1753825344/WhatsApp_Video_2025-07-29_at_17.04.41_bti5l9',
  capsule: 'v1753825339/WhatsApp_Video_2025-07-29_at_17.04.51_c8bnyh',
  button: 'v1753825346/WhatsApp_Video_2025-07-29_at_17.04.57_d0hcij',
  scissor: 'v1753825341/WhatsApp_Video_2025-07-29_at_17.05.06_pldaki',
  glassHome: 'v1753825346/WhatsApp_Video_2025-07-29_at_17.05.00_me6tvm',
  doors: 'v1754391792/WhatsApp_Video_2025-07-29_at_17.04.46_o0ewhc',
};
