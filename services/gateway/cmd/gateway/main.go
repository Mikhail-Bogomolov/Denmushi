package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/denmushi/denmushi/packages/shared/config"
	sharedhttp "github.com/denmushi/denmushi/packages/shared/httputil"
	"github.com/denmushi/denmushi/packages/shared/logger"
	"github.com/denmushi/denmushi/services/gateway/internal/ws"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

func main() {
	log, err := logger.New("gateway")
	if err != nil {
		panic(err)
	}
	defer log.Sync()

	cfg := config.Load(8080)

	opt, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		log.Fatal("redis parse failed", zap.Error(err))
	}
	rdb := redis.NewClient(opt)
	defer rdb.Close()

	hub := ws.NewHub(rdb, cfg, log)
	go hub.Run()

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		sharedhttp.JSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "gateway"})
	})
	mux.HandleFunc("GET /ws", hub.HandleWS)

	authTarget, _ := url.Parse(getEnv("AUTH_SERVICE_URL", "http://localhost:8081"))
	msgTarget, _ := url.Parse(getEnv("MESSAGING_SERVICE_URL", "http://localhost:8082"))

	mux.Handle("/api/v1/auth/", newProxy(authTarget))
	mux.Handle("/api/v1/users", newProxy(authTarget))
	mux.Handle("/api/v1/users/", newProxy(authTarget))
	mux.Handle("/api/v1/chats", newProxy(msgTarget))
	mux.Handle("/api/v1/chats/", newProxy(msgTarget))
	mux.Handle("/api/v1/media", newProxy(msgTarget))
	mux.Handle("/api/v1/media/", newProxy(msgTarget))

	handler := sharedhttp.CORS(mux)

	srv := &http.Server{
		Addr:         fmt.Sprintf(":%d", cfg.Port),
		Handler:      handler,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
	}

	go func() {
		log.Info("gateway starting", zap.Int("port", cfg.Port))
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatal("server error", zap.Error(err))
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
	log.Info("gateway stopped")
}

func newProxy(target *url.URL) http.Handler {
	proxy := httputil.NewSingleHostReverseProxy(target)
	originalDirector := proxy.Director
	proxy.Director = func(req *http.Request) {
		originalDirector(req)
		req.Host = target.Host
	}
	return proxy
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
