FROM docker:cli AS docker

FROM jenkins/jenkins:lts-jdk21
USER root
RUN apt-get update && apt-get install -y --no-install-recommends jq openssl && rm -rf /var/lib/apt/lists/*
COPY --from=docker /usr/local/bin/docker /usr/local/bin/
COPY --from=docker /usr/local/libexec/docker/cli-plugins /usr/local/libexec/docker/cli-plugins
RUN jenkins-plugin-cli --plugins workflow-aggregator git credentials-binding junit pipeline-stage-view configuration-as-code job-dsl
COPY jenkins.yaml /opt/jenkins.yaml
ENV CASC_JENKINS_CONFIG=/opt/jenkins.yaml JAVA_OPTS=-Djenkins.install.runSetupWizard=false
