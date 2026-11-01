
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Crear servidor
const app = express();
const PORT = 4000;

// Habilitar CORS y recibir JSON
app.use(cors());
app.use(express.json());

// Crear carpetas si no existen
const carpetaUploads = path.join(__dirname, "uploads");
const carpetaObras = path.join(__dirname, "data", "obras");

fs.mkdirSync(carpetaUploads, { recursive: true });
fs.mkdirSync(carpetaObras, { recursive: true });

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
        const { folio, titulo, categoria, descripcion, autor } = req.body;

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

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});
