package handler

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	sharedauth "github.com/denmushi/denmushi/packages/shared/auth"
	"github.com/denmushi/denmushi/packages/shared/httputil"
	"github.com/denmushi/denmushi/packages/shared/models"
	"github.com/google/uuid"
)

const maxUploadSize = 25 << 20 // 25 MB

var uploadDir = getUploadDir()

func getUploadDir() string {
	if dir := os.Getenv("UPLOAD_DIR"); dir != "" {
		return dir
	}
	return "data/uploads"
}

func (h *Handler) registerMedia(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/media/upload", h.auth(h.uploadMedia))
	mux.HandleFunc("GET /api/v1/media/files/{fileID}", h.serveMedia)
}

func (h *Handler) uploadMedia(w http.ResponseWriter, r *http.Request, claims *sharedauth.Claims) {
	_ = claims
	if err := os.MkdirAll(uploadDir, 0o755); err != nil {
		httputil.Error(w, http.StatusInternalServerError, "storage unavailable", "INTERNAL")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxUploadSize)
	if err := r.ParseMultipartForm(maxUploadSize); err != nil {
		httputil.Error(w, http.StatusBadRequest, "file too large or invalid form", "BAD_REQUEST")
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		httputil.Error(w, http.StatusBadRequest, "file is required", "BAD_REQUEST")
		return
	}
	defer file.Close()

	ext := strings.ToLower(filepath.Ext(header.Filename))
	msgType := models.MsgTypeFile
	switch ext {
	case ".jpg", ".jpeg", ".png", ".gif", ".webp":
		msgType = models.MsgTypePhoto
	case ".mp4", ".webm", ".mov":
		msgType = models.MsgTypeVideo
	}

	fileID := uuid.New().String() + ext
	destPath := filepath.Join(uploadDir, fileID)
	out, err := os.Create(destPath)
	if err != nil {
		httputil.Error(w, http.StatusInternalServerError, "failed to save file", "INTERNAL")
		return
	}
	defer out.Close()

	if _, err := io.Copy(out, file); err != nil {
		httputil.Error(w, http.StatusInternalServerError, "failed to save file", "INTERNAL")
		return
	}

	url := fmt.Sprintf("/api/v1/media/files/%s", fileID)
	httputil.JSON(w, http.StatusCreated, map[string]any{
		"url":          url,
		"message_type": msgType,
		"filename":     header.Filename,
		"size":         header.Size,
	})
}

func (h *Handler) serveMedia(w http.ResponseWriter, r *http.Request) {
	fileID := filepath.Base(r.PathValue("fileID"))
	if fileID == "" || strings.Contains(fileID, "..") {
		httputil.Error(w, http.StatusBadRequest, "invalid file", "BAD_REQUEST")
		return
	}
	path := filepath.Join(uploadDir, fileID)
	if _, err := os.Stat(path); err != nil {
		httputil.Error(w, http.StatusNotFound, "file not found", "NOT_FOUND")
		return
	}
	http.ServeFile(w, r, path)
}
