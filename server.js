
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Crear servidor
const app = express();
const PORT = process.env.PORT || 4000;

// Habilitar CORS y recibir JSON
app.use(cors());
app.use(express.json());

// Crear carpetas si no existen
const carpetaUploads = path.join(__dirname, "uploads");
const carpetaObras = path.join(__dirname, "data", "obras");
const carpetaCasos = path.join(__dirname, "data", "casos");
const carpetaNotificaciones = path.join(__dirname, "data", "notificaciones");

fs.mkdirSync(carpetaUploads, { recursive: true });
fs.mkdirSync(carpetaObras, { recursive: true });
fs.mkdirSync(carpetaCasos, { recursive: true });
fs.mkdirSync(carpetaNotificaciones, { recursive: true });

// Configurar almacenamiento de archivos con Multer
const almacenamiento = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, carpetaUploads);
    },
    filename: (req, file, cb) => {
        const nombreUnico = Date.now() + "-" + file.originalname;
        cb(null, nombreUnico);
    }
});

const upload = multer({ storage: almacenamiento });

// Ruta de prueba
app.get("/", (req, res) => {
    res.send("Servidor REGISTRA-IP funcionando correctamente");
});

// Registrar una obra
app.post("/obras", upload.single("archivo"), (req, res) => {
    try {
        const { folio, titulo, categoria, descripcion, autor, correoAutor } = req.body;

        // Comprobar que se recibió el archivo
        if (!req.file) {
            return res.status(400).json({
                mensaje: "Debes seleccionar un archivo"
            });
        }

        // Comprobar los metadatos obligatorios
        if (!folio || !titulo || !categoria || !autor) {
            fs.unlinkSync(req.file.path);

            return res.status(400).json({
                mensaje: "Faltan datos obligatorios de la obra"
            });
        }

        // Crear objeto con los datos de la obra
        const obra = {
            folio,
            titulo,
            categoria,
            descripcion,
            autor,
            correoAutor: correoAutor || "",
            archivo: req.file.filename,
            fechaRegistro: new Date().toISOString()
        };

        // Guardar los metadatos en un archivo JSON
        const rutaJSON = path.join(carpetaObras, `${folio}.json`);

        fs.writeFileSync(
            rutaJSON,
            JSON.stringify(obra, null, 2)
        );

        res.status(201).json({
            mensaje: "Obra registrada correctamente",
            obra
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            mensaje: "Error al registrar la obra"
        });
    }
});

// Consultar todas las obras
app.get("/obras", (req, res) => {
    try {
        const archivos = fs.readdirSync(carpetaObras);

        const obras = archivos
            .filter(archivo => archivo.endsWith(".json"))
            .map(archivo => {
                const contenido = fs.readFileSync(
                    path.join(carpetaObras, archivo),
                    "utf8"
                );

                return JSON.parse(contenido);
            });

        res.json(obras);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            mensaje: "Error al consultar las obras"
        });
    }
});

// Normalizar texto para comparar títulos y descripciones
function obtenerPalabras(texto) {
    return String(texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter(palabra => palabra.length > 2);
}

// Comparación educativa basada en palabras únicas compartidas.
// Es una simulación educativa, no un algoritmo profesional de detección de plagio.
function compararTextos(a, b) {
    const palabrasA = new Set(obtenerPalabras(a));
    const palabrasB = new Set(obtenerPalabras(b));
    const totalUnicas = new Set([...palabrasA, ...palabrasB]).size;

    if (totalUnicas === 0) return 0;

    const compartidas = [...palabrasA].filter(palabra => palabrasB.has(palabra)).length;
    return Math.round((compartidas / totalUnicas) * 100);
}

// Consultar las tres obras más similares a una obra específica
app.get("/obras/:folio/similares", (req, res) => {
    try {
        const archivos = fs.readdirSync(carpetaObras);
        const obras = archivos
            .filter(archivo => archivo.endsWith(".json"))
            .map(archivo => JSON.parse(fs.readFileSync(path.join(carpetaObras, archivo), "utf8")));

        const obraOriginal = obras.find(obra => obra.folio === req.params.folio);

        if (!obraOriginal) {
            return res.status(404).json({ mensaje: "No se encontró la obra solicitada" });
        }

        const textoOriginal = `${obraOriginal.titulo || ""} ${obraOriginal.descripcion || ""}`;
        const similares = obras
            .filter(obra => obra.folio !== obraOriginal.folio)
            .map(obra => ({
                ...obra,
                similitud: compararTextos(
                    textoOriginal,
                    `${obra.titulo || ""} ${obra.descripcion || ""}`
                )
            }))
            .sort((a, b) => b.similitud - a.similitud)
            .slice(0, 3);

        if (obraOriginal.correoAutor) {
            similares.filter(obra => obra.similitud > 70).forEach(obra => {
                crearNotificacion(obraOriginal.correoAutor, "coincidencia", "Coincidencia detectada", "La obra " + obraOriginal.titulo + " presenta " + obra.similitud + "% de similitud con " + obra.titulo + ".", "");
            });
        }

        res.json({ obraOriginal, similares });
    } catch (error) {
        console.error(error);
        res.status(500).json({ mensaje: "Error al comparar las obras" });
    }
});

// PRÁCTICA 7: EXPEDIENTES DE CASOS

const estadosCaso = ["Reportado", "En revisión", "Resuelto"];

function leerCasos() {
    return fs.readdirSync(carpetaCasos)
        .filter(archivo => archivo.endsWith(".json"))
        .map(archivo => JSON.parse(
            fs.readFileSync(path.join(carpetaCasos, archivo), "utf8")
        ));
}

// Centro de notificaciones
function leerNotificaciones() {
    return fs.readdirSync(carpetaNotificaciones)
        .filter(nombre => nombre.endsWith(".json"))
        .map(nombre => JSON.parse(
            fs.readFileSync(path.join(carpetaNotificaciones, nombre), "utf8")
        ));
}

function crearNotificacion(correo, tipo, titulo, mensaje, folioCaso) {
    if (!correo) return;

    const existentes = leerNotificaciones();
    const clave = tipo + "|" + mensaje;

    if (existentes.some(item => item.correo === correo && item.clave === clave)) return;

    const id = "NOTIF-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    const notificacion = {
        id,
        correo,
        tipo,
        titulo,
        mensaje,
        folioCaso: folioCaso || "",
        clave,
        leida: false,
        fecha: new Date().toISOString()
    };

    fs.writeFileSync(
        path.join(carpetaNotificaciones, id + ".json"),
        JSON.stringify(notificacion, null, 2)
    );
}

app.get("/notificaciones", (req, res) => {
    try {
        const correo = String(req.query.correo || "").trim().toLowerCase();

        if (!correo) {
            return res.status(400).json({
                mensaje: "Debes indicar el correo del usuario."
            });
        }

        const lista = leerNotificaciones()
            .filter(n => String(n.correo).toLowerCase() === correo)
            .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

        res.json(lista);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            mensaje: "Error al consultar las notificaciones."
        });
    }
});

app.patch("/notificaciones/:id/leida", (req, res) => {
    try {
        const ruta = path.join(
            carpetaNotificaciones,
            path.basename(req.params.id) + ".json"
        );

        if (!fs.existsSync(ruta)) {
            return res.status(404).json({
                mensaje: "No se encontró la notificación."
            });
        }

        const item = JSON.parse(fs.readFileSync(ruta, "utf8"));
        const correo = String(req.body.correo || "").trim().toLowerCase();

        if (!correo || String(item.correo).toLowerCase() !== correo) {
            return res.status(403).json({
                mensaje: "No tienes permiso para modificar esta notificación."
            });
        }

        item.leida = true;
        fs.writeFileSync(ruta, JSON.stringify(item, null, 2));

        res.json({
            mensaje: "Notificación marcada como leída.",
            notificacion: item
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            mensaje: "Error al actualizar la notificación."
        });
    }
});

// Consultar todos los casos registrados
app.get("/casos", (req, res) => {
    try {
        const casos = leerCasos().sort(
            (a, b) => new Date(b.fechaReporte) - new Date(a.fechaReporte)
        );

        res.json(casos);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            mensaje: "Error al consultar los casos"
        });
    }
});

// Crear un expediente nuevo
app.post("/casos", (req, res) => {
    try {
        const {
            folioObraOriginal,
            folioObraSospechosa,
            porcentajeSimilitud,
            correoUsuario,
            nombreUsuario
        } = req.body;

        if (
            !folioObraOriginal ||
            !folioObraSospechosa ||
            porcentajeSimilitud === undefined ||
            porcentajeSimilitud === null
        ) {
            return res.status(400).json({
                mensaje: "Debes proporcionar los folios de ambas obras y el porcentaje de similitud"
            });
        }

        if (folioObraOriginal === folioObraSospechosa) {
            return res.status(400).json({
                mensaje: "La obra original y la sospechosa deben ser diferentes"
            });
        }

        const porcentaje = Number(porcentajeSimilitud);

        if (!Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100) {
            return res.status(400).json({
                mensaje: "El porcentaje debe estar entre 0 y 100"
            });
        }

        const obrasRegistradas = fs.readdirSync(carpetaObras)
            .filter(archivo => archivo.endsWith(".json"))
            .map(archivo => JSON.parse(
                fs.readFileSync(path.join(carpetaObras, archivo), "utf8")
            ));

        const foliosObras = new Set(obrasRegistradas.map(obra => obra.folio));

        if (!foliosObras.has(folioObraOriginal) || !foliosObras.has(folioObraSospechosa)) {
            return res.status(404).json({
                mensaje: "No se encontraron ambas obras registradas"
            });
        }

        const casos = leerCasos();

        const siguienteNumero = casos.reduce((mayor, caso) => {
            const coincidencia = String(caso.folio || "").match(/^CASO-1826-(\d+)$/);
            return coincidencia ? Math.max(mayor, Number(coincidencia[1])) : mayor;
        }, 0) + 1;

        const folio = `CASO-1826-${String(siguienteNumero).padStart(3, "0")}`;

        const fechaActual = new Date().toISOString();

        const caso = {
            folio,
            folioObraOriginal,
            folioObraSospechosa,
            porcentajeSimilitud: porcentaje,
            estado: "Reportado",
            fechaReporte: fechaActual,
            fechaEstado: fechaActual,
            correoCreador: correoUsuario || "",
            nombreCreador: nombreUsuario || ""
        };

        fs.writeFileSync(
            path.join(carpetaCasos, `${folio}.json`),
            JSON.stringify(caso, null, 2)
        );

        if (porcentaje > 70) {
            crearNotificacion(
                correoUsuario,
                "coincidencia",
                "Coincidencia detectada",
                "Se detectó una similitud de " + porcentaje + "% entre " + folioObraOriginal + " y " + folioObraSospechosa + ".",
                folio
            );
        }

        res.status(201).json({
            mensaje: "Caso reportado correctamente",
            caso
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            mensaje: "Error al crear el caso"
        });
    }
});

// Cambiar el estado únicamente al siguiente paso permitido
app.patch("/casos/:folio/estado", (req, res) => {
    try {
        const { estado } = req.body;
        const rol = String(req.headers["x-rol"] || "").toLowerCase();

        if (rol !== "moderador" && rol !== "administrador") {
            return res.status(403).json({
                mensaje: "Acceso denegado: solo Moderadores o Administradores pueden cambiar el estado de los casos."
            });
        }

        const rutaCaso = path.join(carpetaCasos, `${req.params.folio}.json`);

        if (!fs.existsSync(rutaCaso)) {
            return res.status(404).json({
                mensaje: "No se encontró el caso solicitado"
            });
        }

        if (!estadosCaso.includes(estado)) {
            return res.status(400).json({
                mensaje: "El estado indicado no es válido"
            });
        }

        const caso = JSON.parse(fs.readFileSync(rutaCaso, "utf8"));
        const indiceActual = estadosCaso.indexOf(caso.estado);
        const indiceNuevo = estadosCaso.indexOf(estado);

        if (indiceNuevo !== indiceActual + 1) {
            return res.status(400).json({
                mensaje: "Transición inválida. Los casos deben avanzar de Reportado a En revisión y después a Resuelto."
            });
        }

        const estadoAnterior = caso.estado;
        caso.estado = estado;
        caso.fechaEstado = new Date().toISOString();

        fs.writeFileSync(rutaCaso, JSON.stringify(caso, null, 2));

        crearNotificacion(
            caso.correoCreador,
            "estado",
            "Actualización de expediente",
            "El caso " + caso.folio + " cambió de " + estadoAnterior + " a " + estado + ".",
            caso.folio
        );

        res.json({
            mensaje: "Estado del caso actualizado correctamente",
            caso
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            mensaje: "Error al actualizar el estado del caso"
        });
    }
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor ejecutándose en el puerto ${PORT}`);
});
