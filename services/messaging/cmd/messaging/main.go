package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/denmushi/denmushi/packages/shared/config"
	"github.com/denmushi/denmushi/packages/shared/logger"
	"github.com/denmushi/denmushi/services/messaging/internal/handler"
	"github.com/denmushi/denmushi/services/messaging/internal/repository"
	"github.com/denmushi/denmushi/services/messaging/internal/service"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
	"go.uber.org/zap"
)

func main() {
	log, err := logger.New("messaging")
	if err != nil {
		panic(err)
	}
	defer log.Sync()

	cfg := config.Load(8082)

	pool, err := pgxpool.New(context.Background(), cfg.PostgresDSN())
	if err != nil {
		log.Fatal("postgres connect failed", zap.Error(err))
	}
	defer pool.Close()

	opt, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		log.Fatal("redis parse url failed", zap.Error(err))
	}
	rdb := redis.NewClient(opt)
	defer rdb.Close()

	repo := repository.New(pool, rdb)
	svc := service.New(repo, log)
	h := handler.New(svc, cfg, log)

	mux := http.NewServeMux()
	h.Register(mux)

	srv := &http.Server{
		Addr:         fmt.Sprintf(":%d", cfg.Port),
		Handler:      mux,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 60 * time.Second,
	}

	go func() {
		log.Info("messaging service starting", zap.Int("port", cfg.Port))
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
	log.Info("messaging service stopped")
}
